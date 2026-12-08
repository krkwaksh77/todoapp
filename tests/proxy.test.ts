import { NextRequest } from "next/server";
import { getRedirectUrl, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "@/proxy";
import { SESSION_COOKIE } from "@/lib/auth/session";

const req = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, { headers: cookie ? { cookie } : {} });
const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });

describe("src/proxy.ts", () => {
  it("uses the same cookie name as the session module", async () => {
    const res = proxy(req("/todos", `${SESSION_COOKIE}=x`));
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("anonymous page request → redirect to /login?next=<path>", () => {
    const res = proxy(req("/weekly-plans/abc?tab=1"));
    expect(res.status).toBe(307);
    const url = new URL(getRedirectUrl(res)!);
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe("/weekly-plans/abc?tab=1");
  });

  it("anonymous / → /login?next=/", () => {
    const url = new URL(getRedirectUrl(proxy(req("/")))!);
    expect(url.pathname + url.search).toBe("/login?next=%2F");
  });

  it("anonymous /api/* → 401 JSON", async () => {
    const res = proxy(req("/api/todos"));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("with a sid cookie it passes through (route() does the real check)", () => {
    expect(proxy(req("/api/todos", "sid=whatever")).headers.get("x-middleware-next")).toBe("1");
    expect(getRedirectUrl(proxy(req("/todos", "sid=whatever")))).toBeNull();
  });

  it.each(["/", "/todos", "/weekly-plans/1", "/goals", "/api/todos", "/api/me", "/loginx", "/authors"])(
    "matcher runs on %s",
    (path) => expect(matches(path)).toBe(true),
  );

  it.each([
    "/login",
    "/login?next=%2Ftodos",
    "/auth/github",
    "/auth/GitHub",
    "/auth/github/callback?code=x",
    "/auth/logout",
    "/_next/static/chunks/main.js",
    "/_next/image?url=x",
    "/favicon.ico",
    "/robots.txt",
    "/file.svg",
  ])("matcher skips %s", (path) => expect(matches(path)).toBe(false));
});
