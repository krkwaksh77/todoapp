import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Types } from "mongoose";
import { Session } from "@/models/Session";
import { User } from "@/models/User";

export const SESSION_COOKIE = "sid";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const sha256 = (value: string) => createHash("sha256").update(value).digest();
const hashToken = (token: string) => sha256(token).toString("hex");

/** Constant-time string comparison; hashing first makes inputs equal-length, so it never throws. */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

/** Starts a new session and returns the opaque token for the cookie. Only its sha256 is stored. */
export async function createSession(userId: Types.ObjectId): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await Session.create({
    _id: hashToken(token),
    user_id: userId,
    expires_at: new Date(Date.now() + SESSION_TTL_SECONDS * 1000),
  });
  return token;
}

/** Returns the user of a live (unexpired) session, or null. */
export async function getSessionUser(token: string | null | undefined) {
  if (!token) return null;
  const session = await Session.findOne({ _id: hashToken(token), expires_at: { $gt: new Date() } }).lean();
  if (!session) return null;
  return User.findById(session.user_id).lean();
}

export async function deleteSession(token: string | null | undefined): Promise<void> {
  if (token) await Session.deleteOne({ _id: hashToken(token) });
}

const isHttps = () => /^https:/i.test(process.env.APP_URL?.trim() ?? "");

export function sessionCookie() {
  return { httpOnly: true, sameSite: "lax" as const, path: "/", secure: isHttps(), maxAge: SESSION_TTL_SECONDS };
}

export function expiredCookie() {
  return { ...sessionCookie(), maxAge: 0 };
}

/** Reads one cookie value from a raw `Cookie` request header. */
export function parseCookie(header: string | null | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq !== -1 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}
