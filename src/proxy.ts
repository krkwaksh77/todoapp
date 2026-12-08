import { NextResponse, type NextRequest } from "next/server";

// Same value as SESSION_COOKIE in src/lib/auth/session.ts (not imported: that module pulls in mongoose).
const SESSION_COOKIE = "sid";

/**
 * Optimistic check only: is there a `sid` cookie at all? `route()` does the real session check.
 * Anonymous page requests go to `/login?next=<path>`, anonymous `/api/*` requests get 401 JSON.
 */
export function proxy(req: NextRequest) {
  if (req.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const login = new URL("/login", req.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Never runs on /login, /auth/*, Next assets, favicon.ico or any path with a file extension.
  matcher: ["/((?!login$|login/|auth$|auth/|_next/|favicon\\.ico$|.*\\.[^/]+$).*)"],
};
