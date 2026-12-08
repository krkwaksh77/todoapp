import { expect, type APIRequestContext, type Page } from "@playwright/test";

// Shared by the e2e setup/specs. The fake server is started by `dev-memory.mjs --fake-github` (playwright webServer).
export const FAKE_GITHUB_URL = `http://127.0.0.1:${process.env.FAKE_GITHUB_PORT ?? 3101}`;
export const APP_ORIGIN = "http://localhost:3100";
export const STORAGE_STATE = "e2e/.auth/user.json";

/** API mutations must carry the APP_URL Origin (CSRF rule); Playwright's request context sends none by itself. */
export const ORIGIN_HEADER = { origin: APP_ORIGIN };

export type FakeUser = { id: number; login: string };
export const avatarUrl = (user: FakeUser) => `${FAKE_GITHUB_URL}/avatars/${user.id}.svg`;

/** Sets the identity the fake GitHub hands out on the next authorize. */
export async function setNextUser(request: APIRequestContext, user: FakeUser) {
  const res = await request.post(`${FAKE_GITHUB_URL}/__fake/next-user`, { data: user });
  expect(res.status()).toBe(200);
}

/** Logs in through the login page's GitHub button and waits for the signed-in header. */
export async function loginViaUI(page: Page, user: FakeUser) {
  await setNextUser(page.request, user);
  await page.goto("/login");
  await page.getByRole("link", { name: "GitHub로 로그인" }).click();
  await page.waitForURL((url) => url.origin === APP_ORIGIN && url.pathname === "/");
  await expect(page.getByText(user.login, { exact: true })).toBeVisible();
}
