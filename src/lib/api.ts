import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { appOrigin } from "@/lib/auth/config";
import { expiredCookie, getSessionUser, parseCookie, SESSION_COOKIE } from "@/lib/auth/session";
import { connectDB } from "@/lib/db";
import { OwnerScopeError, ownerContext } from "@/lib/owner-scope";
import { OBJECT_ID_RE } from "@/lib/validation";

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) => new HttpError(400, message, details);
export const notFound = (what: string) => new HttpError(404, `${what} not found`);

export function assertId(id: string): string {
  if (!OBJECT_ID_RE.test(id)) throw badRequest("invalid id");
  return id;
}

export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw badRequest("body must be valid JSON");
  }
  return schema.parse(body);
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

const SAFE_METHODS = new Set(["GET", "HEAD"]);

/**
 * Connects to the DB, authenticates the `sid` session cookie (401 otherwise), requires mutations to come
 * from the APP_URL origin (403 otherwise), runs the handler as that user (owner scope), and maps thrown
 * errors to JSON error responses.
 */
export function route<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      await connectDB();
      const user = await getSessionUser(parseCookie(req.headers.get("cookie"), SESSION_COOKIE));
      if (!user) {
        const res = NextResponse.json({ error: "unauthorized" }, { status: 401 });
        res.cookies.set(SESSION_COOKIE, "", expiredCookie());
        return res;
      }
      if (!SAFE_METHODS.has(req.method) && req.headers.get("origin") !== appOrigin()) {
        return NextResponse.json({ error: "forbidden" }, { status: 403 });
      }
      return await ownerContext.run({ userId: user._id }, () => handler(req, ctx));
    } catch (err) {
      // Let Next.js handle its own control-flow errors (e.g. prerender interruption on request-time APIs).
      unstable_rethrow(err);
      if (err instanceof OwnerScopeError) {
        console.error(`[auth] owner-scope violation: ${err.message}`);
        return NextResponse.json({ error: "internal error" }, { status: 500 });
      }
      if (err instanceof HttpError) {
        return NextResponse.json({ error: err.message, details: err.details }, { status: err.status });
      }
      if (err instanceof ZodError) {
        return NextResponse.json({ error: "validation failed", details: err.issues }, { status: 400 });
      }
      if (err instanceof Error && (err.name === "ValidationError" || err.name === "CastError")) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      console.error(err);
      return NextResponse.json({ error: "internal error" }, { status: 500 });
    }
  };
}

export const noContent = () => new Response(null, { status: 204 });
