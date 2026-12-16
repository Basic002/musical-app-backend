import crypto from 'crypto';

// Détection de l'environnement de production ou hébergement cloud
export const isProd = process.env.NODE_ENV === 'production' || !!process.env.RENDER;

/**
 * Secret utilisé pour signer les cookies de session et les jetons d'authentification.
 * - En production : SESSION_SECRET est OBLIGATOIRE (le serveur refuse de démarrer sinon).
 * - En développement : un secret aléatoire est généré à chaque démarrage si absent
 *   (les sessions et jetons locaux sont alors invalidés à chaque redémarrage).
 * Ne jamais mettre de valeur par défaut en dur : elle serait publique dans le dépôt.
 */
const resolveSecret = () => {
  const secret = process.env.SESSION_SECRET?.trim();

  if (secret) {
    if (secret.length < 32) {
      const msg = 'SESSION_SECRET est trop court (32 caractères minimum).';
      if (isProd) throw new Error(msg);
      console.warn(`⚠️ ${msg}`);
    }
    return secret;
  }

  if (isProd) {
    throw new Error('SESSION_SECRET doit être défini en production.');
  }

  console.warn('⚠️ SESSION_SECRET non défini : secret aléatoire temporaire utilisé (développement uniquement).');
  return crypto.randomBytes(48).toString('base64url');
};

export const SESSION_SECRET = resolveSecret();
