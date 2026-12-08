// Starts an in-memory MongoDB, then `next <mode>` pointed at it.
// Used by the e2e suite and handy for trying the app without a MongoDB install.
// Usage: node scripts/dev-memory.mjs [--fake-github] [dev|start] [port]
//   --fake-github  also start scripts/fake-github.mjs and point the app's GitHub login at it (e2e only).
import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith("--")));
const [mode = "dev", port = process.env.PORT ?? "3000"] = argv.filter((a) => !a.startsWith("--"));
for (const flag of flags) if (flag !== "--fake-github") throw new Error(`[dev-memory] unknown flag ${flag}`);

const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri("todoapp");
console.log(`[dev-memory] in-memory MongoDB at ${uri} (data is discarded on exit)`);

// APP_URL matches the port actually served, so the Origin check and OAuth redirect_uri line up.
const env = { ...process.env, MONGODB_URI: uri, APP_URL: `http://localhost:${port}` };

let fakeGithub = null;
if (flags.has("--fake-github")) {
  const { startFakeGithub } = await import("./fake-github.mjs");
  fakeGithub = await startFakeGithub();
  Object.assign(env, {
    TODOAPP_FAKE_GITHUB: "1",
    GITHUB_OAUTH_BASE_URL_OVERRIDE: fakeGithub.url,
    GITHUB_API_BASE_URL_OVERRIDE: fakeGithub.url,
    // Placeholders for the fake server only; never real credentials.
    GITHUB_CLIENT_ID: "fake-github-client-id",
    GITHUB_CLIENT_SECRET: "fake-github-client-secret-not-real",
  });
}

const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", mode, "-p", port], {
  env,
  stdio: "inherit",
});

let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  next.kill();
  await fakeGithub?.close();
  await mongo.stop();
  process.exit(code);
}

process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
next.on("exit", (code) => stop(code ?? 0));
