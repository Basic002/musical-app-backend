import crypto from 'crypto';
import { mapper } from '../models/index.mapper.js';

// Durée de vie d'une session (jeton Bearer et cookie) : 7 jours
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Jeton opaque : 32 octets aléatoires encodés en base64url (43 caractères)
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

/**
 * Ouvre une session pour un utilisateur et renvoie le jeton (à transmettre une seule fois au client).
 */
export const createAuthSession = async (userId) => {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await mapper.authSession.create({ userId, tokenHash: hashToken(token), expiresAt });
  return { token, expiresAt };
};

/** Ferme une session précise (déconnexion). */
export const revokeAuthSession = async (sessionId) => {
  if (sessionId) await mapper.authSession.deleteById(sessionId);
};

/** Ferme toutes les sessions d'un utilisateur, sauf éventuellement la session courante. */
export const revokeUserSessions = async (userId, exceptSessionId = null) => {
  if (userId) await mapper.authSession.deleteByUser(userId, exceptSessionId);
};

const extractBearer = (req) => {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const token = header.replace(/^Bearer\s+/i, '').trim();
  return TOKEN_PATTERN.test(token) ? token : null;
};

/**
 * Middleware d'authentification hybride : jeton Bearer (navigateurs qui bloquent les
 * cookies tiers) ou cookie de session. Dans les deux cas, la session doit exister en base
 * et ne pas être expirée : une session révoquée est refusée immédiatement.
 * Renseigne req.userId et req.authSessionId si l'utilisateur est authentifié.
 */
export const authenticate = async (req, res, next) => {
  req.userId = null;
  req.authSessionId = null;

  const cookieToken = typeof req.session?.authToken === 'string' ? req.session.authToken : null;
  const token = extractBearer(req) || cookieToken;
  if (!token) return next();

  try {
    const session = await mapper.authSession.findValidByHash(hashToken(token));
    if (session) {
      req.userId = String(session.userId);
      req.authSessionId = session._id;
    } else if (token === cookieToken) {
      // Session révoquée ou expirée : on nettoie le cookie de session
      delete req.session.authToken;
    }
  } catch (err) {
    // Base indisponible : la requête est traitée comme non authentifiée
    console.error("Erreur de vérification de session :", err.message);
  }
  next();
};
