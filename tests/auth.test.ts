import mongoose from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as start from "@/app/auth/[provider]/route";
import * as callback from "@/app/auth/[provider]/callback/route";
import * as logout from "@/app/auth/logout/route";
import * as todos from "@/app/api/todos/route";
import { safeNext } from "@/lib/auth/config";
import { GITHUB_API_BASE_URL, GITHUB_OAUTH_BASE_URL } from "@/lib/auth/github";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { Session } from "@/models/Session";
import { User } from "@/models/User";
import { call, loginAs } from "./helpers";

const CLIENT_ID = "test-client-id";
const CLIENT_SECRET = "test-client-secret-value";
const TOKEN = "gho_test_access_token_123";
const CODE = "code-abc";
const STATE = "state-xyz";
const GH_USER = { id: 4242, login: "octocat", avatar_url: "https://avatars.githubusercontent.com/u/4242", name: "Octo" };

beforeEach(() => {
  process.env.GITHUB_CLIENT_ID = CLIENT_ID;
  process.env.GITHUB_CLIENT_SECRET = CLIENT_SECRET;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.GITHUB_CLIENT_ID;
  delete process.env.GITHUB_CLIENT_SECRET;
});

const setCookies = (headers: Headers) => headers.getSetCookie();
const cookieNamed = (headers: Headers, name: string) => setCookies(headers).find((c) => c.startsWith(`${name}=`));

const startLogin = (url = "http://test/auth/github", provider = "github") =>
  call(start.GET, { url, params: { provider }, cookie: null });

type FakeGithub = { token?: { status?: number; body: unknown }; user?: { status?: number; body: unknown } };

/** Stubs global fetch with a GitHub emulation; returns the recorded calls. */
function fakeGithub({
  token = { body: { access_token: TOKEN, token_type: "bearer", scope: "" } },
  user = { body: GH_USER },
}: FakeGithub = {}) {
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === `${GITHUB_OAUTH_BASE_URL}/login/oauth/access_token`) {
      return Response.json(token.body, { status: token.status ?? 200 });
    }
    if (url === `${GITHUB_API_BASE_URL}/user`) return Response.json(user.body, { status: user.status ?? 200 });
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function callbackCall({
  query = `code=${CODE}&state=${STATE}`,
  cookie = `gh_oauth_state=${STATE}; gh_oauth_next=${encodeURIComponent("/todos?x=1")}`,
  provider = "github",
}: { query?: string; cookie?: string | null; provider?: string } = {}) {
  return call(callback.GET, { url: `http://test/auth/${provider}/callback?${query}`, params: { provider }, cookie });
}

async function expectLoginError(res: Awaited<ReturnType<typeof callbackCall>>, code: string) {
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toBe(`http://test/login?error=${code}`);
  expect(cookieNamed(res.headers, SESSION_COOKIE)).toBeUndefined();
  expect(cookieNamed(res.headers, "gh_oauth_state")).toMatch(/Max-Age=0/i);
  expect(await Session.countDocuments()).toBe(0);
}

describe("GET /auth/[provider] (start)", () => {
  it("/auth/github sets an httpOnly state cookie and 302s to GitHub authorize with client_id, redirect_uri, state, empty scope", async () => {
    const res = await startLogin("http://test/auth/github?next=/goals");
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.origin + loc.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(loc.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(loc.searchParams.get("redirect_uri")).toBe("http://test/auth/github/callback");
    expect(loc.searchParams.get("scope")).toBe("");
    expect(loc.searchParams.has("code_challenge")).toBe(false);
    const state = loc.searchParams.get("state")!;
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/); // 32 random bytes, base64url

    const stateCookie = cookieNamed(res.headers, "gh_oauth_state")!;
    expect(stateCookie).toContain(`gh_oauth_state=${state}`);
    expect(stateCookie).toMatch(/HttpOnly/i);
    expect(stateCookie).toMatch(/SameSite=lax/i);
    expect(stateCookie).toMatch(/Path=\/auth/);
    expect(stateCookie).not.toMatch(/Secure/i);
    expect(cookieNamed(res.headers, "gh_oauth_next")).toContain(`gh_oauth_next=${encodeURIComponent("/goals")}`);
  });

  it("uses a different random state on every request", async () => {
    const a = new URL((await startLogin()).headers.get("location")!).searchParams.get("state");
    const b = new URL((await startLogin()).headers.get("location")!).searchParams.get("state");
    expect(a).not.toBe(b);
  });

  it("an unsafe next is stored as /", async () => {
    const res = await startLogin(`http://test/auth/github?next=${encodeURIComponent("//evil.com")}`);
    expect(cookieNamed(res.headers, "gh_oauth_next")).toContain(`gh_oauth_next=${encodeURIComponent("/")};`);
  });

  it("a login started on another host 307s to the APP_URL origin first (query kept)", async () => {
    const res = await startLogin("http://127.0.0.1:3000/auth/github?next=%2Ftodos");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://test/auth/github?next=%2Ftodos");
    expect(cookieNamed(res.headers, "gh_oauth_state")).toBeUndefined();
  });

  it("/auth/GitHub → 308 /auth/github (query kept)", async () => {
    const res = await startLogin("http://test/auth/GitHub?next=%2Ftodos", "GitHub");
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("http://test/auth/github?next=%2Ftodos");
  });

  it("/auth/gitlab → 404", async () => {
    const res = await startLogin("http://test/auth/gitlab", "gitlab");
    expect(res.status).toBe(404);
  });

  it("missing GITHUB_CLIENT_ID → 500 naming the key, never a value", async () => {
    delete process.env.GITHUB_CLIENT_ID;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await startLogin();
    expect(res.status).toBe(500);
    expect(res.json.error).toContain("GITHUB_CLIENT_ID");
    expect(res.text).not.toContain(CLIENT_SECRET);
  });

  it("state cookie is Secure when APP_URL is https", async () => {
    process.env.APP_URL = "https://test";
    try {
      const res = await startLogin("https://test/auth/github");
      expect(cookieNamed(res.headers, "gh_oauth_state")).toMatch(/Secure/i);
      expect(new URL(res.headers.get("location")!).searchParams.get("redirect_uri")).toBe(
        "https://test/auth/github/callback",
      );
    } finally {
      process.env.APP_URL = "http://test";
    }
  });
});

describe("GET /auth/[provider]/callback", () => {
  it("success: exchanges the code, fetches /user, upserts the User, sets sid, clears state, 302s to next", async () => {
    const fetchMock = fakeGithub();
    const res = await callbackCall();

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("http://test/todos?x=1");

    // Token exchange: POST with Accept: application/json and an explicit User-Agent.
    const [exUrl, exInit] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(exUrl)).toBe("https://github.com/login/oauth/access_token");
    expect(exInit.method).toBe("POST");
    const exHeaders = new Headers(exInit.headers);
    expect(exHeaders.get("accept")).toBe("application/json");
    expect(exHeaders.get("user-agent")).toBe("todoapp");
    expect(JSON.parse(String(exInit.body))).toEqual({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      code: CODE,
      redirect_uri: "http://test/auth/github/callback",
    });
    // /user with the bearer token.
    const [userUrl, userInit] = fetchMock.mock.calls[1] as unknown as [URL, RequestInit];
    expect(String(userUrl)).toBe("https://api.github.com/user");
    const userHeaders = new Headers(userInit.headers);
    expect(userHeaders.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(userHeaders.get("user-agent")).toBe("todoapp");

    const sid = cookieNamed(res.headers, SESSION_COOKIE)!;
    expect(sid).toMatch(/HttpOnly/i);
    expect(sid).toMatch(/SameSite=lax/i);
    expect(sid).toMatch(/Path=\//);
    expect(sid).not.toMatch(/Secure/i);
    expect(cookieNamed(res.headers, "gh_oauth_state")).toMatch(/Max-Age=0/i);
    expect(cookieNamed(res.headers, "gh_oauth_next")).toMatch(/Max-Age=0/i);
    expect(await Session.countDocuments()).toBe(1);

    // The new session works on the API.
    const cookie = sid.split(";")[0];
    expect((await call(todos.GET, { cookie })).status).toBe(200);
  });

  it("upserts by github_id; a second login updates username/avatar_url (raw users doc, literal field names)", async () => {
    fakeGithub();
    await callbackCall();
    fakeGithub({ user: { body: { ...GH_USER, login: "renamed", avatar_url: "https://avatars.example/new" } } });
    await callbackCall();

    const docs = await mongoose.connection.db!.collection("users").find().toArray();
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ github_id: 4242, username: "renamed", avatar_url: "https://avatars.example/new" });
    expect(await Session.countDocuments()).toBe(2);
  });

  it("the GitHub access token is persisted nowhere (no users/sessions document, no cookie)", async () => {
    fakeGithub();
    const res = await callbackCall();
    expect(res.status).toBe(302);
    const db = mongoose.connection.db!;
    for (const c of await db.collections()) {
      const docs = await c.find().toArray();
      expect(JSON.stringify(docs)).not.toContain(TOKEN);
    }
    expect((await User.find().lean()).length).toBe(1);
    expect(JSON.stringify(await Session.find().lean())).not.toContain(TOKEN);
    expect(setCookies(res.headers).join("\n")).not.toContain(TOKEN);
  });

  it("never logs code, state, token or client secret", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    fakeGithub();
    await callbackCall();
    fakeGithub({ token: { body: { error: "bad_verification_code" } } });
    await callbackCall();
    await callbackCall({ query: `code=${CODE}&state=wrong` });
    const logged = spies.flatMap((s) => s.mock.calls.flat().map(String)).join("\n");
    expect(logged).toContain("[auth] login ok user=octocat");
    for (const secret of [CODE, STATE, TOKEN, CLIENT_SECRET]) expect(logged).not.toContain(secret);
  });

  it("session fixation: the incoming session is deleted and a different sid is issued", async () => {
    fakeGithub();
    const old = await loginAs("someone", 1);
    const res = await callbackCall({ cookie: `gh_oauth_state=${STATE}; ${old.cookie}` });
    const sid = cookieNamed(res.headers, SESSION_COOKIE)!.split(";")[0];
    expect(sid).not.toBe(old.cookie);
    expect((await call(todos.GET, { cookie: old.cookie })).status).toBe(401);
    expect(await Session.countDocuments()).toBe(1);
  });

  it("without a next cookie it redirects to /", async () => {
    fakeGithub();
    const res = await callbackCall({ cookie: `gh_oauth_state=${STATE}` });
    expect(res.headers.get("location")).toBe("http://test/");
  });

  describe("failures redirect to /login?error=<code> and create no session", () => {
    it.each([
      ["mismatched state", { query: `code=${CODE}&state=other` }],
      ["missing state param", { query: `code=${CODE}` }],
      ["missing state cookie", { cookie: null }],
      ["missing code", { query: `state=${STATE}` }],
    ])("%s → state_mismatch (no GitHub call)", async (_name, opts) => {
      const fetchMock = fakeGithub();
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await expectLoginError(await callbackCall(opts), "state_mismatch");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("GitHub error param (user denied) → denied", async () => {
      fakeGithub();
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await expectLoginError(await callbackCall({ query: `error=access_denied&state=${STATE}` }), "denied");
    });

    it("token exchange 200 with {error} → token_exchange", async () => {
      fakeGithub({ token: { body: { error: "bad_verification_code", error_description: "x" } } });
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await expectLoginError(await callbackCall(), "token_exchange");
    });

    it("token exchange non-200 without access_token → token_exchange", async () => {
      fakeGithub({ token: { status: 500, body: { message: "boom" } } });
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await expectLoginError(await callbackCall(), "token_exchange");
    });

    it("token exchange network error → token_exchange", async () => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await expectLoginError(await callbackCall(), "token_exchange");
    });

    it("/user non-2xx → user_fetch", async () => {
      fakeGithub({ user: { status: 401, body: { message: "Bad credentials" } } });
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await expectLoginError(await callbackCall(), "user_fetch");
    });

    it.each([
      ["non-numeric id", { ...GH_USER, id: "4242" }],
      ["missing id", { login: "x", avatar_url: GH_USER.avatar_url }],
      ["empty login", { ...GH_USER, login: "" }],
      ["non-http avatar_url", { ...GH_USER, avatar_url: "javascript:alert(1)" }],
    ])("/user with %s → user_invalid", async (_name, body) => {
      fakeGithub({ user: { body } });
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await expectLoginError(await callbackCall(), "user_invalid");
      expect(await User.countDocuments()).toBe(0);
    });
  });

  it("/auth/GitHub/callback → 308 /auth/github/callback (query kept)", async () => {
    const res = await callbackCall({ provider: "GitHub" });
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe(`http://test/auth/github/callback?code=${CODE}&state=${STATE}`);
  });

  it("/auth/gitlab/callback → 404", async () => {
    expect((await callbackCall({ provider: "gitlab" })).status).toBe(404);
  });
});

describe("safeNext (open redirect)", () => {
  it.each([
    ["//evil.com", "/"],
    ["/\t/evil.com", "/"],
    ["https://evil.com", "/"],
    ["/\\evil.com", "/"],
    ["javascript:alert(1)", "/"],
    ["http://test.evil.com/x", "/"],
    [null, "/"],
    ["", "/"],
    ["/todos?x=1#h", "/todos?x=1#h"],
    ["http://test/goals", "/goals"],
  ])("%j → %j", (raw, expected) => {
    expect(safeNext(raw)).toBe(expected);
  });

  it.each(["//evil.com", "/\t/evil.com", "https://evil.com"])(
    "callback with next cookie %j redirects to / on the app origin",
    async (next) => {
      fakeGithub();
      const res = await callbackCall({ cookie: `gh_oauth_state=${STATE}; gh_oauth_next=${encodeURIComponent(next)}` });
      expect(res.headers.get("location")).toBe("http://test/");
    },
  );
});

describe("POST /auth/logout", () => {
  it("deletes the Session doc, expires sid, 303s to /login; replaying the old sid → 401", async () => {
    const { cookie } = await loginAs("alice", 1);
    expect((await call(todos.GET, { cookie })).status).toBe(200);

    const res = await call(logout.POST, { method: "POST", url: "http://test/auth/logout", cookie });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("http://test/login");
    expect(cookieNamed(res.headers, SESSION_COOKIE)).toMatch(new RegExp(`^${SESSION_COOKIE}=;.*Max-Age=0`, "i"));
    expect(await Session.countDocuments()).toBe(0);

    const replay = await call(todos.GET, { cookie });
    expect(replay.status).toBe(401);
  });

  it.each([
    ["without Origin", null],
    ["with a foreign Origin", "http://evil.com"],
  ])("%s → 403, session intact", async (_name, origin) => {
    const { cookie } = await loginAs("alice", 1);
    const res = await call(logout.POST, { method: "POST", url: "http://test/auth/logout", cookie, origin });
    expect(res.status).toBe(403);
    expect(await Session.countDocuments()).toBe(1);
    expect((await call(todos.GET, { cookie })).status).toBe(200);
  });

  it("the logout route exports only POST (GET is answered 405 by Next)", () => {
    expect(Object.keys(logout)).toEqual(["POST"]);
  });
});
