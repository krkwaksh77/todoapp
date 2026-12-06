import mongoose from "mongoose";

type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };

const globalForMongoose = globalThis as unknown as { __mongoose?: Cache };
const cache: Cache = globalForMongoose.__mongoose ?? { conn: null, promise: null };
globalForMongoose.__mongoose = cache;

/** Returns a shared mongoose connection; reuses it across hot reloads and requests. */
export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri) {
      throw new Error(
        "MONGODB_URI is not set. Enter a connection string in .env.local (see .env.example) and restart the server.",
      );
    }
    if (!/^mongodb(\+srv)?:\/\//.test(uri)) {
      throw new Error("MONGODB_URI must start with mongodb:// or mongodb+srv:// (check .env.local).");
    }
    cache.promise = mongoose.connect(uri).catch((err) => {
      cache.promise = null;
      throw err;
    });
  }
  cache.conn = await cache.promise;
  return cache.conn;
}
