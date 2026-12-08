import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, inject } from "vitest";
import { connectDB } from "@/lib/db";

// Matches the origin of call()'s default URL (http://test/api).
process.env.APP_URL = "http://test";

beforeAll(async () => {
  process.env.MONGODB_URI = inject("mongoUri");
  await connectDB();
});

afterEach(async () => {
  const db = mongoose.connection.db;
  if (!db) return;
  for (const c of await db.collections()) await c.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  delete (globalThis as { __mongoose?: unknown }).__mongoose;
});
