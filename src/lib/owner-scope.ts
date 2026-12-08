import { AsyncLocalStorage } from "node:async_hooks";
import { Types, type Aggregate, type Query, type Schema } from "mongoose";

/**
 * Per-user data isolation. `route()` runs every API handler inside `ownerContext.run({ userId }, ...)`;
 * models that apply `ownerScope` then filter every query by `user_id`, stamp it on new documents, and
 * throw `OwnerScopeError` when no owner context exists (fail closed). Handlers stay unaware of users.
 */
export class OwnerScopeError extends Error {
  name = "OwnerScopeError";
}

type OwnerStore = { userId: Types.ObjectId };

// Shared on globalThis (like `__mongoose` in db.ts) so hot reloads and duplicate module instances use one store.
const g = globalThis as unknown as { __ownerContext?: AsyncLocalStorage<OwnerStore> };
export const ownerContext = (g.__ownerContext ??= new AsyncLocalStorage<OwnerStore>());

export function requireOwner(): Types.ObjectId {
  const store = ownerContext.getStore();
  if (!store) throw new OwnerScopeError("no owner context: user data accessed outside an authenticated request");
  return store.userId;
}

const OWNER = "user_id";

const FILTER_OPS = [
  "find",
  "findOne",
  "countDocuments",
  "distinct",
  "updateOne",
  "updateMany",
  "deleteOne",
  "deleteMany",
  "findOneAndUpdate",
  "findOneAndDelete",
] as const;
const UPDATE_OPS = ["updateOne", "updateMany", "findOneAndUpdate"] as const;
const REPLACE_OPS = ["replaceOne", "findOneAndReplace"] as const;

// Stages that read/write other collections unscoped, or must be the first stage (so no $match can precede them).
const DENIED_STAGES = new Set([
  "$lookup",
  "$graphLookup",
  "$unionWith",
  "$out",
  "$merge",
  "$geoNear",
  "$search",
  "$searchMeta",
  "$vectorSearch",
  "$collStats",
  "$indexStats",
  "$changeStream",
  "$documents",
]);

const isOwnerPath = (key: string) => key === OWNER || key.startsWith(`${OWNER}.`);
const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

/** Finds a denied stage anywhere in the pipeline (also inside $facet sub-pipelines). */
function findDeniedStage(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    for (const v of value) {
      const hit = findDeniedStage(v);
      if (hit) return hit;
    }
  } else if (isPlainObject(value)) {
    for (const [k, v] of Object.entries(value)) {
      if (DENIED_STAGES.has(k)) return k;
      const hit = findDeniedStage(v);
      if (hit) return hit;
    }
  }
  return undefined;
}

/** Removes any change to the owner field from an update, so ownership can never move. */
function stripOwner(update: Record<string, unknown>) {
  for (const [key, value] of Object.entries(update)) {
    if (isOwnerPath(key)) {
      delete update[key];
    } else if (key.startsWith("$") && isPlainObject(value)) {
      for (const [path, target] of Object.entries(value)) {
        // $rename: { other: "user_id" } would also overwrite the owner.
        if (isOwnerPath(path) || (key === "$rename" && typeof target === "string" && isOwnerPath(target))) {
          delete value[path];
        }
      }
    }
  }
}

type OwnedDoc = { isNew: boolean; get(path: string): unknown; set(path: string, value: unknown): unknown };

function assertOwnedBy(doc: OwnedDoc, owner: Types.ObjectId) {
  const current = doc.get(OWNER);
  if (!(current instanceof Types.ObjectId) || !current.equals(owner)) {
    throw new OwnerScopeError("document does not belong to the current owner");
  }
}

/** Restricts a query to the owner; a client condition on user_id can only narrow the result further. */
function scopeFilter(query: Query<unknown, unknown>, owner: Types.ObjectId) {
  const filter = query.getFilter();
  query.setQuery(OWNER in filter ? { $and: [filter, { [OWNER]: owner }] } : { ...filter, [OWNER]: owner });
}

/** Mongoose plugin: scopes a schema's documents to the owner in `ownerContext` (field `user_id`). */
export function ownerScope(schema: Schema) {
  schema.pre([...FILTER_OPS], { document: false, query: true }, function (this: Query<unknown, unknown>) {
    scopeFilter(this, requireOwner());
  });

  schema.pre([...UPDATE_OPS], { document: false, query: true }, function (this: Query<unknown, unknown>) {
    const update = this.getUpdate();
    if (Array.isArray(update)) throw new OwnerScopeError("pipeline updates are not allowed on owner-scoped models");
    if (update) stripOwner(update as Record<string, unknown>);
  });

  schema.pre([...REPLACE_OPS], { document: false, query: true }, function (this: Query<unknown, unknown>) {
    const owner = requireOwner();
    scopeFilter(this, owner);
    this.setUpdate({ ...(this.getUpdate() as Record<string, unknown>), [OWNER]: owner });
  });

  schema.pre("estimatedDocumentCount", function () {
    throw new OwnerScopeError("estimatedDocumentCount cannot be scoped to an owner");
  });

  schema.pre("aggregate", function (this: Aggregate<unknown>) {
    const owner = requireOwner();
    const pipeline = this.pipeline();
    const denied = findDeniedStage(pipeline);
    if (denied) throw new OwnerScopeError(`aggregate stage ${denied} is not allowed on owner-scoped models`);
    pipeline.unshift({ $match: { [OWNER]: owner } });
  });

  // Overwrites any client-supplied owner on create.
  schema.pre("validate", { document: true, query: false }, function (this: OwnedDoc) {
    const owner = requireOwner();
    if (this.isNew) this.set(OWNER, owner);
  });

  // Also covers saves with validateBeforeSave: false, and updates of loaded documents.
  schema.pre("save", function (this: OwnedDoc) {
    const owner = requireOwner();
    if (this.isNew) this.set(OWNER, owner);
    else assertOwnedBy(this, owner);
  });

  schema.pre("deleteOne", { document: true, query: false }, function (this: OwnedDoc) {
    assertOwnedBy(this, requireOwner());
  });

  schema.pre("insertMany", function (docs: unknown) {
    const owner = requireOwner();
    for (const doc of Array.isArray(docs) ? docs : [docs]) {
      if (doc && typeof (doc as OwnedDoc).set === "function") (doc as OwnedDoc).set(OWNER, owner);
      else if (doc && typeof doc === "object") (doc as Record<string, unknown>)[OWNER] = owner;
    }
  });

  schema.pre("bulkWrite", function () {
    throw new OwnerScopeError("bulkWrite is not allowed on owner-scoped models");
  });
}
