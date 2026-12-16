import mongoose from 'mongoose';

// Session d'authentification : une par connexion (appareil / navigateur).
// Seule l'empreinte SHA-256 du jeton est stockée : une fuite de la base
// ne permet pas de réutiliser les jetons.
const authSessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  tokenHash: {
    type: String,
    required: true,
    unique: true
  },
  expiresAt: {
    type: Date,
    required: true,
    // Index TTL : MongoDB supprime automatiquement les sessions expirées
    index: { expires: 0 }
  }
}, {
  timestamps: true
});

export default authSessionSchema;
