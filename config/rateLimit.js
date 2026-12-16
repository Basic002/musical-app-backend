import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

const MINUTE = 60 * 1000;

// Réponse JSON homogène avec le reste de l'API (le front affiche `message`)
const limitMessage = (texte) => ({ success: false, message: texte });

const baseOptions = {
  standardHeaders: 'draft-8', // en-tête RateLimit standard
  legacyHeaders: false
};

// Clé par adresse IP (les adresses IPv6 sont regroupées par sous-réseau /56)
const ipKey = (req) => ipKeyGenerator(req.ip);

/**
 * Limite globale de l'API : protège contre les abus et le déni de service.
 * Volontairement large pour ne pas gêner les réseaux partagés (école, entreprise).
 */
export const apiLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * MINUTE,
  limit: 500,
  message: limitMessage('Trop de requêtes. Réessayez dans quelques minutes.')
});

/**
 * Connexion — par adresse IP : 10 échecs / 15 min.
 * Les connexions réussies ne sont pas comptées.
 */
export const loginIpLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  message: limitMessage('Trop de tentatives de connexion. Réessayez dans 15 minutes.')
});

/**
 * Connexion — par compte (email) : 10 échecs / 15 min.
 * Freine les attaques distribuées sur un même compte depuis plusieurs IP.
 */
export const loginAccountLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const email = req.body?.email;
    return typeof email === 'string' && email.trim()
      ? `email:${email.trim().toLowerCase()}`
      : `ip:${ipKey(req)}`;
  },
  message: limitMessage('Trop de tentatives de connexion pour ce compte. Réessayez dans 15 minutes.')
});

/**
 * Inscription — par adresse IP : 5 créations de compte / heure.
 */
export const registerLimiter = rateLimit({
  ...baseOptions,
  windowMs: 60 * MINUTE,
  limit: 5,
  message: limitMessage("Trop de créations de compte depuis cette connexion. Réessayez plus tard.")
});

/**
 * Changement de mot de passe — par utilisateur connecté : 5 échecs / 15 min
 * (empêche de deviner le mot de passe actuel avec une session volée).
 */
export const passwordLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * MINUTE,
  limit: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => (req.session?.userId ? `user:${req.session.userId}` : `ip:${ipKey(req)}`),
  message: limitMessage('Trop de tentatives de changement de mot de passe. Réessayez dans 15 minutes.')
});
