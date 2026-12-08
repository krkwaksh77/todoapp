import type { Types } from "mongoose";
import { createSession, SESSION_COOKIE } from "@/lib/auth/session";
import { ownerContext } from "@/lib/owner-scope";
import { User } from "@/models/User";

type Handler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
type AnyParamsHandler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
// `never` ctx: accepts any Route Handler signature (e.g. `RouteContext<"/auth/[provider]">`).
type AnyHandler = (req: Request, ctx: never) => Promise<Response>;

let defaultCookie: string | undefined;

/** Cookie sent by `call()` when the call does not pass `cookie`. */
export function setDefaultCookie(cookie: string | undefined) {
  defaultCookie = cookie;
}

/** Headers of an authenticated same-origin request (default cookie + APP_URL origin). */
export function authHeaders(): Record<string, string> {
  return { ...(defaultCookie && { cookie: defaultCookie }), origin: process.env.APP_URL ?? "" };
}

/**
 * Invokes a Route Handler directly, the way Next.js would.
 * `cookie`/`origin`: `undefined` uses the default (default cookie; APP_URL origin for non-GET), `null` omits the header.
 */
export async function call(
  handler: Handler | AnyHandler,
  opts: {
    method?: string;
    url?: string;
    body?: unknown;
    id?: string;
    /** Route params; defaults to `{ id }`. */
    params?: Record<string, string>;
    cookie?: string | null;
    origin?: string | null;
  } = {},
) {
  const { method = "GET", url = "http://test/api", body, id = "" } = opts;
  const cookie = opts.cookie === undefined ? defaultCookie : opts.cookie;
  const origin = opts.origin === undefined ? (method === "GET" ? null : process.env.APP_URL) : opts.origin;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  const req = new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await (handler as AnyParamsHandler)(req, { params: Promise.resolve(opts.params ?? { id }) });
  const text = await res.text();
  const isJson = res.headers.get("content-type")?.includes("application/json") ?? false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json: any = isJson && text ? JSON.parse(text) : null;
  return { status: res.status, headers: res.headers, text, json };
}

/** Creates (or reuses) a user and a fresh session; returns the `Cookie` header value and the user id. */
export async function loginAs(username: string, githubId: number) {
  const user = await User.findOneAndUpdate(
    { github_id: githubId },
    { username, avatar_url: `https://avatars.example/${githubId}`, last_login_at: new Date() },
    { upsert: true, returnDocument: "after" },
  );
  const token = await createSession(user._id);
  return { cookie: `${SESSION_COOKIE}=${token}`, userId: user._id };
}

/**
 * Runs `fn` as the given user (owner context), for direct model calls in tests. The result is awaited
 * inside the context because mongoose queries are lazy thenables that execute when awaited.
 */
export function asUser<T>(userId: Types.ObjectId, fn: () => T): Promise<Awaited<T>> {
  return ownerContext.run({ userId }, async (): Promise<Awaited<T>> => await fn());
}
