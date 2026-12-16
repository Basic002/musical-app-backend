import mongoose from 'mongoose';

// Ne jamais geler les requêtes HTTP si MongoDB est en attente ou injoignable
mongoose.set('bufferCommands', false);

/**
 * Crée les index déclarés dans les schémas (email unique, expiration automatique des
 * sessions...). Avec bufferCommands à false, la création automatique de Mongoose
 * échoue car les modèles sont compilés avant l'ouverture de la connexion :
 * on la relance donc explicitement une fois connecté.
 */
const ensureIndexes = async () => {
  for (const model of Object.values(mongoose.models)) {
    try {
      await model.createIndexes();
    } catch (error) {
      console.error(`🔴 Index non créés pour ${model.modelName} : ${error.message}`);
    }
  }
};

const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    console.warn("⚠️ MONGO_URI non définie, connexion BDD en attente...");
    return;
  }
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 8000,
    });
    console.log(`🟢 MongoDB Connecté : ${conn.connection.host}`);
    await ensureIndexes();
  } catch (error) {
    console.error(`🔴 Erreur de connexion MongoDB : ${error.message}`);
    // Ne pas crasher le serveur pour que l'API reste en ligne
  }
};

export default connectDB;