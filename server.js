import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import session from 'express-session';
import helmet from 'helmet';
import connectDB from './config/mongoDB.js';
import { SESSION_SECRET, isProd } from './config/secret.js';
import { apiLimiter } from './config/rateLimit.js';
import router from './routes/index.js';
import { initializeEventsCache } from './module/events/events.services.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Compression HTTP Gzip/Brotli pour des temps de transfert ultra-rapides (< 100ms)
app.use(compression());

// Connexion BDD et initialisation du cache d'événements
connectDB();
initializeEventsCache();

// Nombre de proxys de confiance devant l'application (Render / Cloudflare).
// Détermine req.ip, donc la clé des limites de débit : vérifiable via GET /api/health/ip.
// Ne jamais mettre `true` : l'IP deviendrait falsifiable via X-Forwarded-For.
const trustProxyHops = Number.parseInt(process.env.TRUST_PROXY ?? '1', 10);
app.set('trust proxy', Number.isInteger(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 1);
app.disable('x-powered-by');

// En-têtes de sécurité HTTP (CSP, HSTS, nosniff, X-Frame-Options, Referrer-Policy...).
// L'API ne renvoie que du JSON : la CSP par défaut de helmet, très stricte, convient.
app.use(helmet());

// CORS : liste blanche stricte d'origines exactes (jamais de suffixe ni de joker,
// car les cookies de session sont envoyés en cross-site)
const allowedOrigins = new Set(['https://basic002.github.io']);
if (!isProd) {
  ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5000', 'http://127.0.0.1:5000']
    .forEach(o => allowedOrigins.add(o));
}
// Origines supplémentaires séparées par des virgules (ex: FRONTEND_URL=https://mon-front.vercel.app)
(process.env.FRONTEND_URL || '')
  .split(',')
  .map(o => o.trim().replace(/\/$/, ''))
  .filter(Boolean)
  .forEach(o => allowedOrigins.add(o));

app.use(cors({
  origin: (origin, callback) => {
    // Pas d'en-tête Origin (curl, Postman, serveur à serveur) : le CORS ne s'applique pas
    if (!origin) return callback(null, true);

    // Origine exacte autorisée -> en-têtes CORS ; sinon aucun en-tête, le navigateur bloque
    return callback(null, allowedOrigins.has(origin.replace(/\/$/, '')));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin']
}));

// Répondre directement aux requêtes préliminaires OPTIONS (preflight CORS)
// Note: Dans Express 5, app.use(cors(...)) intercepte déjà automatiquement toutes les requêtes OPTIONS sans avoir besoin de app.options('*')

// Limite globale de requêtes par IP (placée après CORS pour que le front puisse lire la réponse 429)
app.use('/api', apiLimiter);

app.use(express.json());

// Configuration de la Session Express
app.use(session({
  name: 'musical_app_sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  proxy: true,
  cookie: { 
    secure: isProd, // true en HTTPS de production
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax', // 'none' obligatoire pour cross-site github.io -> onrender.com
    maxAge: 1000 * 60 * 60 * 24 * 7 // 7 jours
  }
}));

// Import du gestionnaire de jetons hybrides pour les navigateurs qui bloquent les cookies tiers
import { verifyToken } from './config/token.js';

// Middleware d'authentification hybride (Session Cookie + Bearer Token)
app.use((req, res, next) => {
  if (!req.session) {
    req.session = {};
  }
  if (!req.session.userId) {
    const authHeader = req.headers.authorization || req.headers['x-auth-token'];
    if (authHeader) {
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      const verifiedUserId = verifyToken(token);
      if (verifiedUserId) {
        req.session.userId = verifiedUserId;
      }
    }
  }
  next();
});

// Route de santé API (ping)
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: "API opérationnelle ✦", session: !!req.session?.userId });
});

// Diagnostic : renvoie au visiteur sa propre IP telle que vue par le serveur
// (sert à vérifier le réglage TRUST_PROXY, donc le bon fonctionnement des limites de débit)
app.get('/api/health/ip', (req, res) => {
  res.json({ success: true, ip: req.ip });
});

// Branchement des routes principales
app.use('/api', router);

// Gestion globale des erreurs
app.use((err, req, res, next) => {
  console.error("Erreur serveur non interceptée :", err);
  res.status(500).json({ success: false, message: err.message || "Erreur interne du serveur" });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🦇 Serveur démarré sur http://127.0.0.1:${PORT} et http://localhost:${PORT}`);
});