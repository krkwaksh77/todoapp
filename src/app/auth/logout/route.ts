import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/auth/config";
import { deleteSession, expiredCookie, getSessionUser, parseCookie, SESSION_COOKIE } from "@/lib/auth/session";
import { connectDB } from "@/lib/db";

/**
 * Logs out: deletes the Session document, expires `sid`, 303 to `/login`. POST only (a GET returns 405);
 * the Origin must be the APP_URL origin, the same CSRF rule as `route()`.
 */
export async function POST(req: Request) {
  const origin = appOrigin();
  if (req.headers.get("origin") !== origin) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  await connectDB();
  const token = parseCookie(req.headers.get("cookie"), SESSION_COOKIE);
  const user = await getSessionUser(token);
  await deleteSession(token);
  if (user) console.log(`[auth] logout user=${user.username}`);

  const res = NextResponse.redirect(new URL("/login", origin), 303);
  res.cookies.set(SESSION_COOKIE, "", expiredCookie());
  return res;
}
