import * as authServices from './auth.services.js';
import { createAuthSession, revokeAuthSession } from '../../config/auth.js';

/**
 * Ouvre une session en base, l'attache au cookie (identifiant de session régénéré
 * pour éviter la fixation de session) et renvoie le jeton au client.
 */
const startSession = async (req, res, status, payload) => {
    const { token, expiresAt } = await createAuthSession(payload.user._id);

    req.session.regenerate((regenErr) => {
        if (regenErr) {
            console.error("Erreur lors de la régénération de la session :", regenErr);
            return res.status(500).json({ success: false, message: "Erreur d'initialisation de session" });
        }
        req.session.authToken = token;
        req.session.save((saveErr) => {
            if (saveErr) {
                console.error("Erreur lors de la sauvegarde de la session :", saveErr);
                return res.status(500).json({ success: false, message: "Erreur d'initialisation de session" });
            }
            res.status(status).json({ ...payload, token, expiresAt });
        });
    });
};

export const register = async (req, res) => {
    try {
        const result = await authServices.registerService(req.body);
        if (!result.success) return res.status(400).json(result);
        await startSession(req, res, 201, result);
    } catch (error) {
        console.error("Erreur contrôleur register :", error);
        res.status(500).json({ success: false, message: "Erreur interne" });
    }
};

export const login = async (req, res) => {
    try {
        const result = await authServices.loginService(req.body);
        if (!result.success) return res.status(401).json(result);
        await startSession(req, res, 200, { success: true, message: "Connexion réussie !", user: result.user });
    } catch (error) {
        console.error("Erreur contrôleur login :", error);
        res.status(500).json({ success: false, message: "Erreur interne" });
    }
};

export const logout = async (req, res) => {
    // Révoque la session en base : le jeton devient immédiatement inutilisable
    try {
        await revokeAuthSession(req.authSessionId);
    } catch (error) {
        console.error("Erreur lors de la révocation de session :", error);
        return res.status(500).json({ success: false, message: "Erreur lors de la déconnexion" });
    }

    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ success: false, message: "Erreur lors de la déconnexion" });
        }
        res.clearCookie('musical_app_sid');
        res.clearCookie('connect.sid');
        return res.status(200).json({ success: true, message: "Déconnexion réussie" });
    });
};
