import { expect, test } from "@playwright/test";
import { APP_ORIGIN, avatarUrl, loginViaUI, ORIGIN_HEADER, setNextUser, type FakeUser } from "./fake-github";

// Runs in the `auth` project: every test starts anonymous (no storageState).

test("anonymous / redirects to /login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(`${APP_ORIGIN}/login?next=%2F`);
  await expect(page.getByRole("link", { name: "GitHub로 로그인" })).toBeVisible();
});

test("anonymous /login loads once, with no reload loop", async ({ page }) => {
  // framenavigated also fires for same-document history updates (Next's router calls history.replaceState on
  // hydration), so document loads are counted separately: a reload/redirect loop adds a navigation request + load.
  const navigated: string[] = [];
  const documentRequests: string[] = [];
  let loads = 0;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) navigated.push(frame.url());
  });
  page.on("request", (req) => {
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) documentRequests.push(req.url());
  });
  page.on("load", () => loads++);

  await page.goto("/login");
  await expect(page.getByRole("link", { name: "GitHub로 로그인" })).toBeVisible();
  await page.waitForTimeout(2_000); // observation window

  expect(documentRequests).toEqual([`${APP_ORIGIN}/login`]);
  expect(loads).toBe(1);
  expect(navigated.length).toBeGreaterThanOrEqual(1);
  expect(new Set(navigated)).toEqual(new Set([`${APP_ORIGIN}/login`])); // never left /login
  expect(new URL(page.url()).pathname).toBe("/login");
});

test("login via GitHub shows the username and avatar", async ({ page }) => {
  const bob: FakeUser = { id: 2002, login: "bob" };
  await loginViaUI(page, bob);

  const avatar = page.locator(`img[src="${avatarUrl(bob)}"]`);
  await expect(avatar).toBeVisible();
  await expect.poll(() => avatar.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

  const me = await page.request.get("/api/me");
  expect(me.status()).toBe(200);
  expect(await me.json()).toEqual({ username: "bob", avatar_url: avatarUrl(bob) });
});

test("two users cannot see each other's todos", async ({ browser }) => {
  const date = "2034-05-01";
  const ctxA = await browser.newContext({ baseURL: APP_ORIGIN });
  const ctxB = await browser.newContext({ baseURL: APP_ORIGIN });
  try {
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    await loginViaUI(pageA, { id: 3003, login: "carol" });
    await loginViaUI(pageB, { id: 4004, login: "dave" });

    const created = await ctxA.request.post("/api/todos", {
      data: { title: "carol 전용 할 일", date },
      headers: ORIGIN_HEADER,
    });
    expect(created.status()).toBe(201);
    const { id } = (await created.json()) as { id: string };

    // API: dave's list is empty and carol's todo does not exist for him.
    const listA = await ctxA.request.get(`/api/todos?date=${date}`);
    expect(((await listA.json()) as { title: string }[]).map((t) => t.title)).toEqual(["carol 전용 할 일"]);
    const listB = await ctxB.request.get(`/api/todos?date=${date}`);
    expect(listB.status()).toBe(200);
    expect(await listB.json()).toEqual([]);
    expect((await ctxB.request.patch(`/api/todos/${id}`, { data: { status: "done" }, headers: ORIGIN_HEADER })).status()).toBe(404);
    expect((await ctxB.request.delete(`/api/todos/${id}`, { headers: ORIGIN_HEADER })).status()).toBe(404);

    // UI: carol sees it on her todo page, dave does not.
    for (const [page, visible] of [
      [pageA, true],
      [pageB, false],
    ] as const) {
      await page.goto("/todos");
      const loaded = page.waitForResponse((r) => r.url().includes(`/api/todos?date=${date}`) && r.ok());
      await expect(async () => {
        await page.getByLabel("날짜 선택").fill(date);
        await expect(page.getByLabel("날짜 선택")).toHaveValue(date, { timeout: 1_000 });
      }).toPass({ timeout: 30_000 });
      await loaded;
      const rows = page.getByTestId("todo-row").filter({ hasText: "carol 전용 할 일" });
      if (visible) await expect(rows.first()).toBeVisible();
      else await expect(rows).toHaveCount(0);
    }

    // carol's todo is untouched by dave's attempts.
    const after = await ctxA.request.get(`/api/todos?date=${date}`);
    expect(((await after.json()) as { status: string }[]).map((t) => t.status)).toEqual(["todo"]);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});

test("logout returns to /login and the old session cookie gets 401", async ({ page, playwright }) => {
  await loginViaUI(page, { id: 5005, login: "erin" });
  const sid = (await page.context().cookies()).find((c) => c.name === "sid")?.value;
  expect(sid).toBeTruthy();
  expect((await page.request.get("/api/todos")).status()).toBe(200);

  await page.getByRole("button", { name: "로그아웃" }).click();
  await page.waitForURL((url) => url.pathname === "/login");
  expect((await page.context().cookies()).find((c) => c.name === "sid")).toBeUndefined();

  // Replaying the old cookie: the server-side session is gone.
  const replay = await playwright.request.newContext({ baseURL: APP_ORIGIN, extraHTTPHeaders: { cookie: `sid=${sid}` } });
  try {
    expect((await replay.get("/api/todos")).status()).toBe(401);
    expect((await replay.get("/api/me")).status()).toBe(401);
  } finally {
    await replay.dispose();
  }
});

test("/auth/GitHub (capital H) goes through the login flow", async ({ page }) => {
  const frank: FakeUser = { id: 6006, login: "frank" };
  await setNextUser(page.request, frank);
  const hops: number[] = [];
  page.on("response", (r) => {
    if (new URL(r.url()).pathname === "/auth/GitHub") hops.push(r.status());
  });

  await page.goto("/auth/GitHub");
  await page.waitForURL((url) => url.origin === APP_ORIGIN && url.pathname === "/");
  expect(hops).toEqual([308]);
  await expect(page.getByText("frank", { exact: true })).toBeVisible();
  await expect(page.locator(`img[src="${avatarUrl(frank)}"]`)).toBeVisible();
});
