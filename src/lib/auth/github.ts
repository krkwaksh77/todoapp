import { NextResponse } from "next/server";
import { z } from "zod";
import { appOrigin, githubClientId, githubClientSecret } from "@/lib/auth/config";

// The only place GitHub endpoints are defined.
export const GITHUB_OAUTH_BASE_URL = "https://github.com";
export const GITHUB_API_BASE_URL = "https://api.github.com";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * E2E seam: the origin of a fake-GitHub override, or `null` (use real GitHub). Honored only when
 * `TODOAPP_FAKE_GITHUB === "1"` (set only by `scripts/dev-memory.mjs --fake-github`, never in `.env*`) AND the
 * override is an http(s) URL without credentials whose hostname is exactly a loopback name. NODE_ENV is not used.
 */
export function fakeGithubOverride(raw: string | undefined): string | null {
  if (process.env.TODOAPP_FAKE_GITHUB !== "1" || !raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password || !LOOPBACK_HOSTS.has(url.hostname)) return null;
  return url.origin;
}

/** GitHub base URLs, read from the env at call time (never captured at import). */
export const githubOAuthBaseUrl = () =>
  fakeGithubOverride(process.env.GITHUB_OAUTH_BASE_URL_OVERRIDE) ?? GITHUB_OAUTH_BASE_URL;
export const githubApiBaseUrl = () => fakeGithubOverride(process.env.GITHUB_API_BASE_URL_OVERRIDE) ?? GITHUB_API_BASE_URL;

const PROVIDER = "github";
const USER_AGENT = "todoapp";
const TIMEOUT_MS = 10_000;

/** Login failure codes, shown on `/login?error=<code>`. */
export type LoginError = "denied" | "state_mismatch" | "token_exchange" | "user_fetch" | "user_invalid" | "server";

export class LoginFailure extends Error {
  constructor(public code: LoginError) {
    super(code);
  }
}

/**
 * Handles the `[provider]` segment: `null` for `github` (handle the request), 308 to the lowercase path
 * (`/auth/github` + `subpath`, query kept) for other casings such as `/auth/GitHub`, 404 for unknown providers.
 */
export function checkProvider(req: Request, provider: string, subpath = ""): Response | null {
  if (provider === PROVIDER) return null;
  if (provider.toLowerCase() !== PROVIDER) return NextResponse.json({ error: "not found" }, { status: 404 });
  const url = new URL(req.url);
  url.pathname = `/auth/${PROVIDER}${subpath}`;
  return NextResponse.redirect(url, 308);
}

/** Short-lived cookies carrying the OAuth `state` and the post-login `next` path between the two auth routes. */
export const STATE_COOKIE = "gh_oauth_state";
export const NEXT_COOKIE = "gh_oauth_next";
export function oauthCookie(maxAge = 600) {
  const secure = /^https:/i.test(process.env.APP_URL?.trim() ?? "");
  return { httpOnly: true, sameSite: "lax" as const, path: "/auth", secure, maxAge };
}

const callbackUrl = () => `${appOrigin()}/auth/${PROVIDER}/callback`;

/** GitHub authorize URL. Empty scope = public profile only. PKCE is omitted (unverified for OAuth Apps). */
export function authorizeUrl(state: string): URL {
  const url = new URL("/login/oauth/authorize", githubOAuthBaseUrl());
  url.searchParams.set("client_id", githubClientId());
  url.searchParams.set("redirect_uri", callbackUrl());
  url.searchParams.set("state", state);
  url.searchParams.set("scope", "");
  return url;
}

const TokenResponse = z.object({ access_token: z.string().min(1) });

/** Exchanges the code for an access token. Success = `access_token` in the body, whatever the HTTP status. */
export async function exchangeCode(code: string): Promise<string> {
  const payload = JSON.stringify({
    client_id: githubClientId(),
    client_secret: githubClientSecret(),
    code,
    redirect_uri: callbackUrl(),
  });
  let body: unknown;
  try {
    const res = await fetch(new URL("/login/oauth/access_token", githubOAuthBaseUrl()), {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": USER_AGENT },
      body: payload,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    body = await res.json();
  } catch {
    throw new LoginFailure("token_exchange");
  }
  const parsed = TokenResponse.safeParse(body);
  if (!parsed.success) throw new LoginFailure("token_exchange");
  return parsed.data.access_token;
}

const GithubUser = z.object({
  id: z.number().int().positive(),
  login: z.string().min(1),
  avatar_url: z.url({ protocol: /^https?$/ }),
  name: z.string().nullish(),
});
export type GithubUser = z.infer<typeof GithubUser>;

/** Fetches and validates the authenticated user's public profile. The token is used only here. */
export async function fetchGithubUser(token: string): Promise<GithubUser> {
  let res: Response;
  try {
    res = await fetch(new URL("/user", githubApiBaseUrl()), {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new LoginFailure("user_fetch");
  }
  if (!res.ok) throw new LoginFailure("user_fetch");
  const parsed = GithubUser.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new LoginFailure("user_invalid");
  return parsed.data;
}
