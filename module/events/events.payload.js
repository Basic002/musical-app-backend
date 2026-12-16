import crypto from 'crypto';
import zlib from 'zlib';
import { promisify } from 'util';

// ─── Réponse GET /api/events préparée à l'avance ──────────────────────────────
// La liste complète pèse plusieurs Mo : au lieu de la sérialiser et de la compresser
// à chaque visite (~1 s de calcul), on la prépare une fois par actualisation du
// catalogue, en brotli et en gzip, avec un ETag pour répondre « 304 inchangé ».

const gzip = promisify(zlib.gzip);
const brotli = promisify(zlib.brotliCompress);

// Champs redondants retirés de la réponse : `_embedded` répète nom de salle, ville
// et coordonnées déjà présents à la racine, `country` vaut toujours « France »
const toPublicEvent = ({ _embedded, country, ...event }) => event;

const payloads = new WeakMap();

/**
 * @param {{ apiEvents: object[] }} cacheData contenu du cache des concerts
 * @returns {Promise<{ etag: string, json: Buffer, gzip: Buffer, br: Buffer }>}
 */
export const buildEventsPayload = (cacheData) => {
  let payload = payloads.get(cacheData);
  if (!payload) {
    payload = (async () => {
      const events = (cacheData.apiEvents || []).map(toPublicEvent);
      const json = Buffer.from(JSON.stringify({ success: true, events }));
      const etag = `"${crypto.createHash('sha1').update(json).digest('base64url')}"`;
      // Compression hors du fil principal (pool de threads de Node)
      const [gzipped, brotlied] = await Promise.all([
        gzip(json, { level: 9 }),
        brotli(json, {
          params: {
            [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
            [zlib.constants.BROTLI_PARAM_QUALITY]: 9,
            [zlib.constants.BROTLI_PARAM_SIZE_HINT]: json.length
          }
        })
      ]);
      return { etag, json, gzip: gzipped, br: brotlied };
    })();
    payloads.set(cacheData, payload);
    payload.catch(() => payloads.delete(cacheData));
  }
  return payload;
};

/** Encodage à utiliser selon l'en-tête Accept-Encoding du navigateur. */
export const pickEncoding = (acceptEncoding = '') => {
  const accepts = (name) => {
    const match = acceptEncoding.match(new RegExp(`(?:^|,)\\s*${name}\\s*(?:;\\s*q\\s*=\\s*([0-9.]+))?`, 'i'));
    return Boolean(match) && (match[1] === undefined || Number(match[1]) > 0);
  };
  if (accepts('br')) return 'br';
  if (accepts('gzip')) return 'gzip';
  return 'identity';
};
