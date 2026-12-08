import { createRequire } from "node:module";
import mongoose, { Types, type Model, type Schema } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";
import { OwnerScopeError, ownerScope } from "@/lib/owner-scope";
import { Goal } from "@/models/Goal";
import { Todo } from "@/models/Todo";
import { WeeklyPlan } from "@/models/WeeklyPlan";
import { asUser } from "./helpers";

const require = createRequire(import.meta.url);
const { queryOperations } = require("mongoose/lib/constants") as { queryOperations: readonly string[] };

const D = "2026-12-06";
const A = new Types.ObjectId();
const B = new Types.ObjectId();
const raw = () => mongoose.connection.db!.collection("todos");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const T = Todo as Model<any>;

/** One call per mongoose query operation (used both outside and inside an owner context). */
const OPS: Record<string, (aId: Types.ObjectId) => PromiseLike<unknown>> = {
  countDocuments: () => T.countDocuments({}),
  distinct: () => T.distinct("title"),
  estimatedDocumentCount: () => T.estimatedDocumentCount(),
  find: () => T.find({}),
  findOne: (aId) => T.findOne({ _id: aId }),
  findOneAndReplace: (aId) => T.findOneAndReplace({ _id: aId }, { title: "x", date: D }),
  findOneAndUpdate: (aId) => T.findOneAndUpdate({ _id: aId }, { title: "x" }),
  replaceOne: (aId) => T.replaceOne({ _id: aId }, { title: "x", date: D }),
  updateMany: () => T.updateMany({}, { title: "x" }),
  updateOne: (aId) => T.updateOne({ _id: aId }, { title: "x" }),
  deleteMany: () => T.deleteMany({}),
  deleteOne: (aId) => T.deleteOne({ _id: aId }),
  findOneAndDelete: (aId) => T.findOneAndDelete({ _id: aId }),
};

let aId: Types.ObjectId;
beforeEach(async () => {
  aId = (await asUser(A, () => Todo.create({ title: "a", date: D })))._id;
  await asUser(B, () => Todo.create({ title: "b", date: D }));
});

/** User A's todo as stored, read without the plugin. */
const aRaw = () => raw().findOne({ _id: aId });

describe("schema", () => {
  it.each([
    ["Todo", Todo],
    ["WeeklyPlan", WeeklyPlan],
    ["Goal", Goal],
  ] as const)("%s has required user_id -> User, owner-led indexes and the plugin", (_name, M) => {
    const schema = M.schema as unknown as Schema;
    const path = schema.path("user_id");
    expect(path.instance).toBe("ObjectId");
    expect(path.options).toMatchObject({ required: true, ref: "User" });
    const ownerLed = schema.indexes().filter(([keys]) => Object.keys(keys)[0] === "user_id");
    expect(ownerLed.length).toBeGreaterThan(0);
    expect(ownerLed.every(([keys]) => Object.keys(keys).length > 1)).toBe(true);
    expect((schema as unknown as { plugins: { fn: unknown }[] }).plugins.some((p) => p.fn === ownerScope)).toBe(true);
  });
});

describe("outside an owner context", () => {
  it("covers every mongoose query operation", () => {
    expect(queryOperations.length).toBe(13);
    expect(Object.keys(OPS).sort()).toEqual([...queryOperations].sort());
  });

  it.each([...queryOperations])("%s throws OwnerScopeError", async (op) => {
    await expect(OPS[op](aId)).rejects.toBeInstanceOf(OwnerScopeError);
  });

  it.each([
    ["Todo", () => Todo.find()],
    ["WeeklyPlan", () => WeeklyPlan.find()],
    ["Goal", () => Goal.find()],
  ])("%s.find throws", async (_n, q) => {
    await expect(q()).rejects.toBeInstanceOf(OwnerScopeError);
  });

  it("aggregate, insertMany, bulkWrite, create and save throw", async () => {
    await expect(Todo.aggregate([{ $match: {} }])).rejects.toBeInstanceOf(OwnerScopeError);
    await expect(Todo.insertMany([{ title: "i", date: D }])).rejects.toBeInstanceOf(OwnerScopeError);
    await expect(
      Todo.bulkWrite([{ insertOne: { document: { title: "w", date: D, user_id: A } } }]),
    ).rejects.toBeInstanceOf(OwnerScopeError);
    await expect(Todo.create({ title: "c", date: D, user_id: A })).rejects.toBeInstanceOf(OwnerScopeError);
    await expect(new Todo({ title: "s", date: D, user_id: A }).save({ validateBeforeSave: false })).rejects.toBeInstanceOf(
      OwnerScopeError,
    );
    expect(await raw().countDocuments()).toBe(2);
  });
});

describe("inside an owner context (user B vs user A's todo)", () => {
  const asB = <R>(fn: () => R) => asUser(B, fn);

  it("scopes every query operation (estimatedDocumentCount throws)", async () => {
    const results: Record<string, unknown> = {};
    for (const op of queryOperations) {
      if (op === "estimatedDocumentCount") {
        await expect(asB(() => OPS[op](aId))).rejects.toBeInstanceOf(OwnerScopeError);
        continue;
      }
      results[op] = await asB(() => OPS[op](aId));
      expect(await aRaw(), `A's todo after ${op}`).toMatchObject({ title: "a", user_id: A });
      // Re-create B's doc if a delete op removed it, so each op sees the same data.
      if (!(await raw().findOne({ user_id: B }))) await asB(() => Todo.create({ title: "b", date: D }));
      await raw().updateOne({ user_id: B }, { $set: { title: "b", date: D } });
    }
    expect(results.countDocuments).toBe(1);
    expect(results.distinct).toEqual(["b"]);
    expect((results.find as { title: string }[]).map((t) => t.title)).toEqual(["b"]);
    expect(results.findOne).toBeNull();
    expect(results.findOneAndReplace).toBeNull();
    expect(results.findOneAndUpdate).toBeNull();
    expect(results.findOneAndDelete).toBeNull();
    expect(results.replaceOne).toMatchObject({ matchedCount: 0 });
    expect(results.updateOne).toMatchObject({ matchedCount: 0 });
    expect(results.deleteOne).toMatchObject({ deletedCount: 0 });
    expect(results.updateMany).toMatchObject({ matchedCount: 1 });
    expect(results.deleteMany).toMatchObject({ deletedCount: 1 });
  });

  it("a client filter on user_id cannot widen the scope", async () => {
    expect(await asB(() => Todo.find({ user_id: A }))).toEqual([]);
    expect(await asB(() => Todo.countDocuments({ user_id: { $ne: B } }))).toBe(0);
  });

  it("create and insertMany stamp the caller as owner, overriding user_id", async () => {
    const c = await asB(() => Todo.create({ title: "c", date: D, user_id: A }));
    expect((await raw().findOne({ _id: c._id }))?.user_id).toEqual(B);
    await asB(() => Todo.insertMany([{ title: "i", date: D, user_id: A }]));
    expect((await raw().findOne({ title: "i" }))?.user_id).toEqual(B);
  });

  it("updates cannot change user_id", async () => {
    await asB(() => Todo.updateOne({}, { user_id: A }));
    await asB(() => Todo.updateMany({}, { $set: { user_id: A, title: "set" } }));
    await asB(() => Todo.findOneAndUpdate({}, { $rename: { title: "user_id" } }));
    await asB(() => Todo.updateOne({}, { $unset: { user_id: 1 } }));
    expect(await raw().findOne({ user_id: B })).toMatchObject({ title: "set" });
    expect(await raw().countDocuments({ user_id: A })).toBe(1);
  });

  it("replace sets the owner instead of orphaning the document", async () => {
    await asB(() => Todo.replaceOne({ title: "b" }, { title: "r", date: D, user_id: A }));
    expect(await raw().findOne({ title: "r" })).toMatchObject({ user_id: B });
  });

  it("documents of another owner cannot be saved or deleted", async () => {
    const doc = await asUser(A, () => Todo.findById(aId));
    doc!.title = "hijack";
    await expect(asB(() => doc!.save())).rejects.toBeInstanceOf(OwnerScopeError);
    await expect(asB(() => doc!.deleteOne())).rejects.toBeInstanceOf(OwnerScopeError);
    expect(await aRaw()).toMatchObject({ title: "a" });
  });

  it("bulkWrite always throws", async () => {
    await expect(asB(() => Todo.bulkWrite([{ deleteMany: { filter: {} } }]))).rejects.toBeInstanceOf(OwnerScopeError);
    expect(await raw().countDocuments()).toBe(2);
  });
});

describe("aggregate", () => {
  it("prepends $match on the owner", async () => {
    const rows = await asUser(B, () => Todo.aggregate([{ $group: { _id: null, n: { $sum: 1 } } }]));
    expect(rows).toEqual([{ _id: null, n: 1 }]);
  });

  it.each([
    [{ $lookup: { from: "todos", localField: "_id", foreignField: "_id", as: "x" } }],
    [{ $graphLookup: { from: "todos", startWith: "$_id", connectFromField: "_id", connectToField: "_id", as: "x" } }],
    [{ $unionWith: { coll: "todos" } }],
    [{ $out: "stolen" }],
    [{ $merge: { into: "stolen" } }],
    [{ $geoNear: { near: [0, 0], distanceField: "d" } }],
    [{ $search: { text: { query: "a", path: "title" } } }],
    [{ $facet: { nested: [{ $lookup: { from: "todos", localField: "_id", foreignField: "_id", as: "x" } }] } }],
  ])("rejects %j", async (stage) => {
    await expect(asUser(B, () => Todo.aggregate([stage as never]))).rejects.toBeInstanceOf(OwnerScopeError);
  });
});
