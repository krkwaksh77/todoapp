import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  authorizeUrl,
  fakeGithubOverride,
  GITHUB_API_BASE_URL,
  GITHUB_OAUTH_BASE_URL,
  githubApiBaseUrl,
  githubOAuthBaseUrl,
} from "@/lib/auth/github";

// The e2e fake-GitHub seam: overrides need the explicit flag AND an exact loopback http(s) URL.
const KEYS = ["TODOAPP_FAKE_GITHUB", "GITHUB_OAUTH_BASE_URL_OVERRIDE", "GITHUB_API_BASE_URL_OVERRIDE", "GITHUB_CLIENT_ID"];
const FAKE = "http://127.0.0.1:3101";

beforeEach(() => {
  for (const k of KEYS) delete process.env[k];
});
afterEach(() => {
  for (const k of KEYS) delete process.env[k];
});

describe("fake GitHub override", () => {
  it("is ignored without TODOAPP_FAKE_GITHUB=1", () => {
    process.env.GITHUB_OAUTH_BASE_URL_OVERRIDE = FAKE;
    process.env.GITHUB_API_BASE_URL_OVERRIDE = FAKE;
    expect(githubOAuthBaseUrl()).toBe(GITHUB_OAUTH_BASE_URL);
    expect(githubApiBaseUrl()).toBe(GITHUB_API_BASE_URL);
    for (const flag of ["0", "true", "yes", " 1", ""]) {
      process.env.TODOAPP_FAKE_GITHUB = flag;
      expect(githubOAuthBaseUrl()).toBe(GITHUB_OAUTH_BASE_URL);
      expect(githubApiBaseUrl()).toBe(GITHUB_API_BASE_URL);
    }
  });

  it("is honored with the flag for exact loopback http(s) hosts, read at call time", () => {
    process.env.TODOAPP_FAKE_GITHUB = "1";
    expect(githubOAuthBaseUrl()).toBe(GITHUB_OAUTH_BASE_URL); // no override set
    process.env.GITHUB_OAUTH_BASE_URL_OVERRIDE = FAKE;
    process.env.GITHUB_API_BASE_URL_OVERRIDE = "http://localhost:3101/";
    expect(githubOAuthBaseUrl()).toBe(FAKE);
    expect(githubApiBaseUrl()).toBe("http://localhost:3101");
    expect(fakeGithubOverride("http://[::1]:3101")).toBe("http://[::1]:3101");
    expect(fakeGithubOverride("https://localhost:8443")).toBe("https://localhost:8443");
  });

  it.each([
    "http://127.0.0.1.evil.com",
    "http://user@localhost",
    "http://user:pw@127.0.0.1:3101",
    "http://:pw@localhost",
    "https://evil.com",
    "ftp://localhost",
    "http://localhost.evil.com",
    "http://evil.com#@localhost",
    "http://0.0.0.0:3101",
    "javascript:alert(1)",
    "not a url",
  ])("rejects %s even with the flag", (raw) => {
    process.env.TODOAPP_FAKE_GITHUB = "1";
    expect(fakeGithubOverride(raw)).toBeNull();
    process.env.GITHUB_OAUTH_BASE_URL_OVERRIDE = raw;
    process.env.GITHUB_API_BASE_URL_OVERRIDE = raw;
    expect(githubOAuthBaseUrl()).toBe(GITHUB_OAUTH_BASE_URL);
    expect(githubApiBaseUrl()).toBe(GITHUB_API_BASE_URL);
  });

  it("authorizeUrl() follows the override only while the flag is set", () => {
    process.env.GITHUB_CLIENT_ID = "test-client";
    process.env.GITHUB_OAUTH_BASE_URL_OVERRIDE = FAKE;
    expect(authorizeUrl("s").origin).toBe(GITHUB_OAUTH_BASE_URL);
    process.env.TODOAPP_FAKE_GITHUB = "1";
    expect(authorizeUrl("s").origin).toBe(FAKE);
    expect(authorizeUrl("s").pathname).toBe("/login/oauth/authorize");
  });
});
