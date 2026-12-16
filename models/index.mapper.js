import userMapper from './user.mapper.js';
import eventMapper from './event.mapper.js';
import authSessionMapper from './authSession.mapper.js';

export const mapper = {
    user: userMapper,
    event: eventMapper,
    authSession: authSessionMapper
};