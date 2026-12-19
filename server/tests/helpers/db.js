import mongoose from 'mongoose';
import { connectDb } from '../../src/config/db.js';

/**
 * Connect to this worker's test database and build all indexes (unique email, unique key
 * hash) before tests run, so duplicate checks behave exactly as in production.
 * Import the app (or models) before calling this, so the models are registered.
 */
export async function connectTestDb() {
  try {
    await connectDb(process.env.MONGO_URI);
  } catch (err) {
    throw new Error(
      `MongoDB is not reachable at ${process.env.MONGO_URI}. Start it with "npm run db:up".`,
      { cause: err },
    );
  }
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

/** Empty every collection but keep indexes. */
export async function clearTestDb() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

/** Drop this worker's database and disconnect. */
export async function closeTestDb() {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
