import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { appOrigin, ConfigError, safeNext } from "@/lib/auth/config";
import { authorizeUrl, checkProvider, NEXT_COOKIE, oauthCookie, STATE_COOKIE } from "@/lib/auth/github";

/** Starts GitHub login: state cookie + 302 to the GitHub authorize page. */
export async function GET(req: Request, ctx: RouteContext<"/auth/[provider]">) {
  const other = checkProvider(req, (await ctx.params).provider);
  if (other) return other;
  try {
    const url = new URL(req.url);
    const origin = appOrigin();
    // Cookies and redirect_uri live on the APP_URL host; start the flow there.
    if (url.origin !== origin) return NextResponse.redirect(new URL(url.pathname + url.search, origin), 307);

    const state = randomBytes(32).toString("base64url");
    const res = NextResponse.redirect(authorizeUrl(state), 302);
    res.cookies.set(STATE_COOKIE, state, oauthCookie());
    res.cookies.set(NEXT_COOKIE, safeNext(url.searchParams.get("next")), oauthCookie());
    return res;
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    console.error(`[auth] ${err.message}`);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
