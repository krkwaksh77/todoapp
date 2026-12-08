/** A missing/invalid server setting. The message names the env key, never its value. */
export class ConfigError extends Error {}

function requiredEnv(key: "APP_URL" | "GITHUB_CLIENT_ID" | "GITHUB_CLIENT_SECRET"): string {
  const value = process.env[key]?.trim();
  if (!value) throw new ConfigError(`${key} is not set. Add it to .env.local (see .env.example) and restart the server.`);
  return value;
}

/** Origin of the canonical app URL (`APP_URL`), used for the mutation Origin check. Read lazily. */
export function appOrigin(): string {
  return new URL(requiredEnv("APP_URL")).origin;
}

export const githubClientId = () => requiredEnv("GITHUB_CLIENT_ID");
export const githubClientSecret = () => requiredEnv("GITHUB_CLIENT_SECRET");

/**
 * Same-origin redirect target for a user-supplied `next`. The raw string is never used: it is parsed
 * against APP_URL and rebuilt from pathname + search + hash, so `//evil.com`, `/\t/evil.com`,
 * `https://evil.com` or `javascript:` (other origins after WHATWG parsing) all become `/`.
 */
export function safeNext(raw: string | null | undefined): string {
  const origin = appOrigin();
  let url: URL;
  try {
    url = new URL(raw || "/", origin);
  } catch {
    return "/";
  }
  return url.origin === origin ? url.pathname + url.search + url.hash : "/";
}
