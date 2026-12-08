// Fake GitHub OAuth + API for e2e tests (no internet, no real GitHub account).
// Started by `node scripts/dev-memory.mjs --fake-github`; can also run alone: `node scripts/fake-github.mjs`.
// Binds 127.0.0.1 only. The app talks to it only when TODOAPP_FAKE_GITHUB=1 (see src/lib/auth/github.ts).
//
//   GET  /login/oauth/authorize?redirect_uri&state  -> 302 redirect_uri?code=<code>&state=<state>
//   POST /login/oauth/access_token {code}           -> {access_token} (or {error:"bad_verification_code"})
//   GET  /user  (Authorization: Bearer <token>)     -> {id, login, avatar_url, name}
//   POST /__fake/next-user {id, login}              -> identity used by the following authorize calls
//   GET  /avatars/<id>.svg                          -> local avatar image
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

export const FAKE_GITHUB_HOST = "127.0.0.1";
export const fakeGithubPort = () => Number(process.env.FAKE_GITHUB_PORT ?? 3101);

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let data = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });

function parseBody(raw, contentType = "") {
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(raw || "{}");
    } catch {
      return {};
    }
  }
  return Object.fromEntries(new URLSearchParams(raw));
}

function avatarSvg(login) {
  const letter = (login[0] ?? "?").toUpperCase().replace(/[^A-Z0-9]/g, "?");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#24292f"/><text x="32" y="42" font-size="32" text-anchor="middle" fill="#fff" font-family="sans-serif">${letter}</text></svg>`;
}

/** Starts the fake server; resolves to `{ url, close() }`. */
export function startFakeGithub({ port = fakeGithubPort(), host = FAKE_GITHUB_HOST } = {}) {
  const base = `http://${host}:${port}`;
  let nextUser = { id: 1001, login: "alice" };
  const codes = new Map(); // code -> user (single use)
  const tokens = new Map(); // access token -> user
  const users = new Map(); // id -> user (for avatars)
  const profile = (u) => ({ id: u.id, login: u.login, avatar_url: `${base}/avatars/${u.id}.svg`, name: null });

  const json = (res, status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", base);
    try {
      if (req.method === "GET" && url.pathname === "/login/oauth/authorize") {
        const redirectUri = url.searchParams.get("redirect_uri");
        if (!redirectUri) return json(res, 400, { error: "redirect_uri required" });
        const code = randomBytes(16).toString("hex");
        codes.set(code, nextUser);
        users.set(nextUser.id, nextUser);
        const target = new URL(redirectUri);
        target.searchParams.set("code", code);
        const state = url.searchParams.get("state");
        if (state !== null) target.searchParams.set("state", state);
        res.writeHead(302, { location: target.toString() });
        return res.end();
      }
      if (req.method === "POST" && url.pathname === "/login/oauth/access_token") {
        const body = parseBody(await readBody(req), req.headers["content-type"]);
        const user = codes.get(String(body.code ?? ""));
        if (!user) return json(res, 200, { error: "bad_verification_code" });
        codes.delete(String(body.code));
        const token = `gho_fake_${randomBytes(16).toString("hex")}`;
        tokens.set(token, user);
        return json(res, 200, { access_token: token, token_type: "bearer", scope: "" });
      }
      if (req.method === "GET" && url.pathname === "/user") {
        const token = /^Bearer (.+)$/i.exec(req.headers.authorization ?? "")?.[1];
        const user = token && tokens.get(token);
        if (!user) return json(res, 401, { message: "Bad credentials" });
        return json(res, 200, profile(user));
      }
      if (req.method === "POST" && url.pathname === "/__fake/next-user") {
        const body = parseBody(await readBody(req), "application/json");
        const id = Number(body.id);
        if (!Number.isInteger(id) || id <= 0 || typeof body.login !== "string" || !body.login) {
          return json(res, 400, { error: "expected {id: positive integer, login: string}" });
        }
        nextUser = { id, login: body.login };
        return json(res, 200, nextUser);
      }
      const avatar = /^\/avatars\/(\d+)\.svg$/.exec(url.pathname);
      if (req.method === "GET" && avatar) {
        const user = users.get(Number(avatar[1])) ?? { login: "?" };
        res.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "no-store" });
        return res.end(avatarSvg(user.login));
      }
      return json(res, 404, { message: "Not Found" });
    } catch (err) {
      return json(res, 500, { error: String(err) });
    }
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      console.log(`[fake-github] listening on ${base}`);
      const close = () =>
        new Promise((done) => {
          server.close(() => done());
          server.closeAllConnections(); // keep-alive sockets would otherwise hold close() open
        });
      resolve({ url: base, close });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const fake = await startFakeGithub();
  const stop = () => fake.close().then(() => process.exit(0));
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
