import express from 'express';
import * as authControllers from './auth.controllers.js';
import { loginIpLimiter, loginAccountLimiter, registerLimiter } from '../../config/rateLimit.js';

const router = express.Router();

// Créer un compte
router.post('/register', registerLimiter, authControllers.register);

// Se connecter (crée la session)
router.post('/login', loginIpLimiter, loginAccountLimiter, authControllers.login);

// Se déconnecter (détruit la session)
router.post('/logout', authControllers.logout);

export default router;