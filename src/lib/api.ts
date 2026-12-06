import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { connectDB } from "@/lib/db";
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

/** Connects to the DB and maps thrown errors to JSON error responses. */
export function route<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      await connectDB();
      return await handler(req, ctx);
    } catch (err) {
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
