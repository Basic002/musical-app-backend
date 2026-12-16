import * as eventsServices from './events.services.js';
import { pickEncoding } from './events.payload.js';

export const getAllEvents = async (req, res) => {
    try {
        const payload = await eventsServices.getEventsPayload();

        // Le navigateur garde la liste et revalide à chaque visite : si elle n'a pas
        // changé, il reçoit un simple « 304 » au lieu de plusieurs centaines de Ko
        res.set({
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-cache',
            ETag: payload.etag
        });
        res.vary('Accept-Encoding');
        if (req.fresh) return res.status(304).end();

        // Réponse déjà compressée : le middleware compression la laisse telle quelle
        const encoding = pickEncoding(req.get('Accept-Encoding'));
        if (encoding !== 'identity') res.set('Content-Encoding', encoding);
        const body = encoding === 'br' ? payload.br : encoding === 'gzip' ? payload.gzip : payload.json;
        return res.status(200).send(body);
    } catch (error) {
        // 503 : le serveur vient de démarrer et n'a pas encore pu collecter les concerts
        if (error.status === 503) {
            res.set('Retry-After', '30');
            return res.status(503).json({
                success: false,
                message: "Le catalogue des concerts est en cours de chargement, réessayez dans quelques instants."
            });
        }
        console.error("Erreur dans le contrôleur des événements :", error);
        res.status(500).json({
            success: false,
            message: "Impossible de récupérer les événements."
        });
    }
};
