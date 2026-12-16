import mongoose from 'mongoose';
import CoreMapper from './core.mapper.js';
import authSessionSchema from '../schemas/authSession.schema.js';

class AuthSessionMapper extends CoreMapper {
    constructor() {
        super(mongoose);
        this.model = this.mongoose.model('AuthSession', authSessionSchema);
    }

    async create(data) {
        return await this.model.create(data);
    }

    // Session non expirée correspondant à l'empreinte du jeton
    async findValidByHash(tokenHash) {
        return await this.model.findOne({ tokenHash, expiresAt: { $gt: new Date() } }).lean();
    }

    async deleteById(id) {
        return await this.model.deleteOne({ _id: id });
    }

    // Supprime toutes les sessions d'un utilisateur, sauf éventuellement une
    async deleteByUser(userId, exceptId = null) {
        const filter = { userId };
        if (exceptId) filter._id = { $ne: exceptId };
        return await this.model.deleteMany(filter);
    }
}

export default new AuthSessionMapper();
