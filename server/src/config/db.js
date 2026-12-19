import mongoose from 'mongoose';

const PING_TIMEOUT_MS = 2000;

/**
 * Open the shared Mongoose connection.
 * A short server-selection timeout makes startup fail fast when MongoDB is down.
 * @param {string} uri
 * @returns {Promise<typeof mongoose>}
 */
export function connectDb(uri) {
  mongoose.set('strictQuery', true);
  return mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
}

/** Close the shared connection (used on shutdown and in tests). */
export function disconnectDb() {
  return mongoose.disconnect();
}

/**
 * True only when the driver reports "connected" and MongoDB answers a ping in time.
 * Used by GET /ready, so it never throws.
 * @returns {Promise<boolean>}
 */
export async function isDbReady() {
  if (mongoose.connection.readyState !== 1) return false;
  try {
    const ping = mongoose.connection.db.admin().ping();
    const timeout = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('ping timeout')), PING_TIMEOUT_MS).unref();
    });
    await Promise.race([ping, timeout]);
    return true;
  } catch {
    return false;
  }
}
