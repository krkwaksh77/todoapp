// Starts an in-memory MongoDB, then `next <mode>` pointed at it.
// Used by the e2e suite and handy for trying the app without a MongoDB install.
// Usage: node scripts/dev-memory.mjs [dev|start] [port]
import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";

const [mode = "dev", port = process.env.PORT ?? "3000"] = process.argv.slice(2);
const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri("todoapp");
console.log(`[dev-memory] in-memory MongoDB at ${uri} (data is discarded on exit)`);

const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", mode, "-p", port], {
  env: { ...process.env, MONGODB_URI: uri },
  stdio: "inherit",
});

let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  next.kill();
  await mongo.stop();
  process.exit(code);
}

process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
next.on("exit", (code) => stop(code ?? 0));
