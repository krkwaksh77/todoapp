// Assigns owner-less todos / weekly plans / goals to one GitHub user (see README "기존 데이터 마이그레이션").
// Usage: node scripts/migrate-assign-owner.mjs --github-login <login> [--apply | --revert]
// Works on the raw collections: the owner-scope plugin rejects model queries without an owner context.
import path from "node:path";
import { fileURLToPath } from "node:url";

const COLLECTIONS = ["todos", "weeklyplans", "goals"];
const MARKER = "owner_migrated_at";
const DEFAULT_DB_NAME = "todoapp";

/** Same rule as src/lib/db.ts: a URI without a database path falls back to "todoapp". */
export function resolveDbName(uri) {
  const m = /^mongodb(\+srv)?:\/\/[^/]+\/([^/?]+)/.exec(uri);
  return m ? decodeURIComponent(m[2]) : DEFAULT_DB_NAME;
}

/**
 * @param {import("mongodb").Db} db native driver db
 * @param {{ githubLogin: string, mode?: "dry-run" | "apply" | "revert" }} opts
 * @returns per-collection counts: { user, mode, counts: { [collection]: number } }
 *   dry-run: owner-less docs; apply: docs assigned; revert: docs unassigned
 */
export async function run(db, { githubLogin, mode = "dry-run" }) {
  if (!githubLogin) throw new Error("--github-login <login> is required");
  const user = await db.collection("users").findOne({ username: githubLogin }, { collation: { locale: "en", strength: 2 } });
  if (!user) {
    throw new Error(`No user with GitHub login "${githubLogin}". Log in to the app once first so the user exists.`);
  }
  const counts = {};
  for (const name of COLLECTIONS) {
    const col = db.collection(name);
    // `user_id: null` matches documents where the field is missing or null.
    const ownerless = { user_id: null };
    if (mode === "apply") {
      const res = await col.updateMany(ownerless, { $set: { user_id: user._id, [MARKER]: new Date() } });
      counts[name] = res.modifiedCount;
    } else if (mode === "revert") {
      const res = await col.updateMany(
        { user_id: user._id, [MARKER]: { $exists: true } },
        { $unset: { user_id: "", [MARKER]: "" } },
      );
      counts[name] = res.modifiedCount;
    } else {
      counts[name] = await col.countDocuments(ownerless);
    }
  }
  return { user: { id: user._id, username: user.username }, mode, counts };
}

function parseArgs(argv) {
  const i = argv.indexOf("--github-login");
  const githubLogin = i >= 0 ? argv[i + 1] : undefined;
  if (argv.includes("--apply") && argv.includes("--revert")) throw new Error("Use either --apply or --revert, not both.");
  const mode = argv.includes("--apply") ? "apply" : argv.includes("--revert") ? "revert" : "dry-run";
  return { githubLogin, mode };
}

async function main() {
  process.loadEnvFile(".env.local");
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MONGODB_URI is not set (check .env.local).");
  const { default: mongoose } = await import("mongoose");
  const dbName = resolveDbName(uri);
  const conn = await mongoose.createConnection(uri, { dbName }).asPromise();
  try {
    const opts = parseArgs(process.argv.slice(2));
    console.log(`database: ${dbName}`);
    console.log(`mode: ${opts.mode}`);
    const res = await run(conn.db, opts);
    const verb = { "dry-run": "owner-less", apply: "assigned", revert: "reverted" }[res.mode];
    for (const [name, n] of Object.entries(res.counts)) console.log(`${name}: ${n} ${verb}`);
    if (res.mode === "dry-run") console.log("Nothing changed. Re-run with --apply to assign them (back up first).");
  } finally {
    await conn.close();
  }
}

// Run only when executed directly. Windows paths are case-insensitive (e.g. c:\ vs C:\), so compare them that way.
const norm = (p) => (process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p));
if (process.argv[1] && norm(fileURLToPath(import.meta.url)) === norm(process.argv[1])) {
  main().catch((err) => {
    console.error(`error: ${err.message}`);
    process.exit(1);
  });
}
