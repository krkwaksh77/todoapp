import mongoose, { Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";
import * as todos from "@/app/api/todos/route";
import { call, loginAs } from "./helpers";
import { resolveDbName, run } from "../scripts/migrate-assign-owner.mjs";

const db = () => mongoose.connection.db!;
const col = (n: string) => db().collection(n);
const COLS = ["todos", "weeklyplans", "goals"];

async function seedOwnerless() {
  await col("todos").insertMany([
    { title: "t1", date: "2026-12-06", status: "todo" },
    { title: "t2", date: "2026-12-06", status: "todo" },
  ]);
  await col("weeklyplans").insertOne({ title: "w", startDate: "2026-11-30", endDate: "2026-12-06" });
  await col("goals").insertOne({ title: "g", year: 2026 });
}
const ownerless = (n: string) => col(n).countDocuments({ user_id: { $exists: false } });

describe("migrate-assign-owner", () => {
  it("dry run reports owner-less counts and changes nothing", async () => {
    await loginAs("alice", 1);
    await seedOwnerless();
    const res = await run(db(), { githubLogin: "alice" });
    expect(res.counts).toEqual({ todos: 2, weeklyplans: 1, goals: 1 });
    for (const n of COLS) expect(await col(n).countDocuments({ user_id: { $exists: true } })).toBe(0);
    expect(await col("todos").countDocuments({ owner_migrated_at: { $exists: true } })).toBe(0);
  });

  it("--apply sets user_id only on owner-less docs, leaves owned docs alone, and is idempotent", async () => {
    const alice = await loginAs("alice", 1);
    const bob = await loginAs("bob", 2);
    await seedOwnerless();
    await col("todos").insertOne({ title: "bobs", date: "2026-12-06", status: "todo", user_id: bob.userId });

    const res = await run(db(), { githubLogin: "alice", mode: "apply" });
    expect(res.counts).toEqual({ todos: 2, weeklyplans: 1, goals: 1 });
    expect(await col("todos").countDocuments({ user_id: alice.userId })).toBe(2);
    expect(await col("todos").countDocuments({ user_id: bob.userId, title: "bobs" })).toBe(1);
    expect(await col("todos").countDocuments({ user_id: bob.userId, owner_migrated_at: { $exists: true } })).toBe(0);

    const again = await run(db(), { githubLogin: "alice", mode: "apply" });
    expect(again.counts).toEqual({ todos: 0, weeklyplans: 0, goals: 0 });
  });

  it("--apply also assigns docs whose user_id is null", async () => {
    const alice = await loginAs("alice", 1);
    await col("todos").insertOne({ title: "nulled", date: "2026-12-06", status: "todo", user_id: null });
    expect((await run(db(), { githubLogin: "alice" })).counts).toEqual({ todos: 1, weeklyplans: 0, goals: 0 });
    await run(db(), { githubLogin: "alice", mode: "apply" });
    expect(await col("todos").countDocuments({ title: "nulled", user_id: alice.userId })).toBe(1);
  });

  it("--apply fails clearly when the login has no User", async () => {
    await seedOwnerless();
    await expect(run(db(), { githubLogin: "ghost", mode: "apply" })).rejects.toThrow(/Log in to the app once first/);
    expect(await ownerless("todos")).toBe(2);
  });

  it("--revert unsets user_id only for docs this migration assigned to that user", async () => {
    const alice = await loginAs("alice", 1);
    await seedOwnerless();
    // owned by alice before the migration: must survive revert
    await col("todos").insertOne({ title: "native", date: "2026-12-06", status: "todo", user_id: alice.userId });
    await run(db(), { githubLogin: "alice", mode: "apply" });

    const res = await run(db(), { githubLogin: "alice", mode: "revert" });
    expect(res.counts).toEqual({ todos: 2, weeklyplans: 1, goals: 1 });
    expect(await ownerless("todos")).toBe(2);
    expect(await col("todos").countDocuments({ title: "native", user_id: alice.userId })).toBe(1);
    expect(await col("todos").countDocuments({ owner_migrated_at: { $exists: true } })).toBe(0);
  });

  it("--revert does not touch docs migrated to a different user", async () => {
    await loginAs("alice", 1);
    await loginAs("bob", 2);
    await seedOwnerless();
    await run(db(), { githubLogin: "alice", mode: "apply" });
    const res = await run(db(), { githubLogin: "bob", mode: "revert" });
    expect(res.counts).toEqual({ todos: 0, weeklyplans: 0, goals: 0 });
    expect(await ownerless("todos")).toBe(0);
  });

  it("importing the module has no side effects", async () => {
    vi.resetModules();
    const envBefore = JSON.stringify(process.env);
    const stateBefore = mongoose.connection.readyState;
    const connsBefore = mongoose.connections.length;
    const mod = await import("../scripts/migrate-assign-owner.mjs");
    expect(typeof mod.run).toBe("function");
    expect(JSON.stringify(process.env)).toBe(envBefore);
    expect(mongoose.connection.readyState).toBe(stateBefore);
    expect(mongoose.connections.length).toBe(connsBefore);
  });

  it("resolveDbName matches the rule in src/lib/db.ts", async () => {
    const cases: [string, string][] = [
      ["mongodb://h/", "todoapp"],
      ["mongodb://h", "todoapp"],
      ["mongodb://h/mydb?x=1", "mydb"],
      ["mongodb+srv://u:p@c.mongodb.net/?retryWrites=true", "todoapp"],
    ];
    // Parity: evaluate the exact regex used by connectDB (read from source) against the same table.
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/lib/db.ts", "utf8");
    const dbRegex = new RegExp(/const hasDbName = \/(.+)\.test\(uri\)/.exec(src)![1].replace(/\/$/, ""));
    for (const [uri, name] of cases) {
      expect(resolveDbName(uri)).toBe(name);
      expect(dbRegex.test(uri)).toBe(name !== "todoapp");
    }
  });

  it("owner-less docs are invisible to a logged-in user until --apply", async () => {
    const alice = await loginAs("alice", 1);
    await seedOwnerless();
    const list = () => call(todos.GET, { url: "http://test/api/todos", cookie: alice.cookie });
    expect((await list()).json).toEqual([]);
    await run(db(), { githubLogin: "alice", mode: "apply" });
    const after = (await list()).json as { title: string }[];
    expect(after.map((t) => t.title).sort()).toEqual(["t1", "t2"]);
    expect(Types.ObjectId.isValid(alice.userId)).toBe(true);
  });
});
