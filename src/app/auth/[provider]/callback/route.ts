import { NextResponse } from "next/server";
import { appOrigin, ConfigError, safeNext } from "@/lib/auth/config";
import {
  checkProvider,
  exchangeCode,
  fetchGithubUser,
  LoginFailure,
  NEXT_COOKIE,
  oauthCookie,
  STATE_COOKIE,
  type LoginError,
} from "@/lib/auth/github";
import { createSession, deleteSession, parseCookie, safeEqual, SESSION_COOKIE, sessionCookie } from "@/lib/auth/session";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";

const readCookie = (header: string | null, name: string) => {
  const raw = parseCookie(header, name);
  try {
    return raw === undefined ? undefined : decodeURIComponent(raw);
  } catch {
    return undefined;
  }
};

/**
 * GitHub redirects here with `code` + `state`. On success: upsert the User, start a new Session, set `sid`,
 * redirect to the saved `next`. Any failure goes to `/login?error=<code>` without a session.
 * The access token is used for one `/user` call and never stored or logged.
 */
export async function GET(req: Request, ctx: RouteContext<"/auth/[provider]/callback">) {
  const other = checkProvider(req, (await ctx.params).provider, "/callback");
  if (other) return other;

  let origin: string;
  try {
    origin = appOrigin();
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    console.error(`[auth] ${err.message}`);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }

  const cookieHeader = req.headers.get("cookie");
  const params = new URL(req.url).searchParams;
  let res: NextResponse;
  try {
    if (params.has("error")) throw new LoginFailure("denied");
    const code = params.get("code");
    const state = params.get("state");
    const expected = readCookie(cookieHeader, STATE_COOKIE);
    if (!code || !state || !expected || !safeEqual(state, expected)) throw new LoginFailure("state_mismatch");

    const profile = await fetchGithubUser(await exchangeCode(code));

    await connectDB();
    const user = await User.findOneAndUpdate(
      { github_id: profile.id },
      { $set: { username: profile.login, avatar_url: profile.avatar_url, name: profile.name ?? null, last_login_at: new Date() } },
      { upsert: true, returnDocument: "after", runValidators: true },
    ).lean();
    if (!user) throw new LoginFailure("server");

    // Session fixation: drop whatever session came in, always issue a new token.
    await deleteSession(parseCookie(cookieHeader, SESSION_COOKIE));
    const token = await createSession(user._id);

    res = NextResponse.redirect(new URL(safeNext(readCookie(cookieHeader, NEXT_COOKIE)), origin), 302);
    res.cookies.set(SESSION_COOKIE, token, sessionCookie());
    console.log(`[auth] login ok user=${profile.login} github_id=${profile.id}`);
  } catch (err) {
    const reason: LoginError = err instanceof LoginFailure ? err.code : "server";
    if (err instanceof LoginFailure) console.warn(`[auth] login failed reason=${reason}`);
    else console.error(`[auth] login failed reason=${reason}`, err instanceof ConfigError ? err.message : err);
    res = NextResponse.redirect(new URL(`/login?error=${reason}`, origin), 302);
  }
  // Single use: the state and next cookies are cleared on every outcome.
  res.cookies.set(STATE_COOKIE, "", oauthCookie(0));
  res.cookies.set(NEXT_COOKIE, "", oauthCookie(0));
  return res;
}
