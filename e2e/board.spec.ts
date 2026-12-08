import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { ORIGIN_HEADER } from "./fake-github";

// Each test works in its own date range so tests don't see each other's todos.

async function createPlan(request: APIRequestContext, data: { title: string; startDate: string; endDate: string }) {
  const res = await request.post("/api/weekly-plans", { data, headers: ORIGIN_HEADER });
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: string };
}

async function createTodo(request: APIRequestContext, data: { title: string; date: string; weeklyPlanId?: string }) {
  const res = await request.post("/api/todos", { data, headers: ORIGIN_HEADER });
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: string };
}

/** Sets the board's anchor date, retrying until the page has hydrated and applied it. */
async function setBoardDate(page: Page, date: string) {
  await expect(async () => {
    await page.getByLabel("기준 날짜").fill(date);
    await expect(page.getByTestId("range")).toHaveText(date, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}

async function openBoard(page: Page, date: string) {
  await page.goto("/");
  await setBoardDate(page, date);
}

const card = (page: Page, title: string) => page.getByTestId("kanban-card").filter({ hasText: title });
const column = (page: Page, status: "todo" | "doing" | "done") => page.getByTestId(`column-${status}`);

/** Drags with real pointer events so dnd-kit's PointerSensor activates. */
async function drag(page: Page, source: Locator, target: Locator) {
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const sx = from.x + from.width / 2;
  const sy = from.y + from.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 12, sy + 12, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
  await page.mouse.up();
}

test("AC10: drag todo → doing → done persists across reload", async ({ page, request }) => {
  const date = "2030-01-07";
  await createTodo(request, { title: "AC10 카드", date });
  await openBoard(page, date);

  await expect(column(page, "todo").getByTestId("kanban-card").filter({ hasText: "AC10 카드" })).toBeVisible();
  await drag(page, card(page, "AC10 카드"), column(page, "doing"));
  await expect(column(page, "doing")).toContainText("AC10 카드");
  const saved = page.waitForResponse(
    (r) => r.request().method() === "PATCH" && r.request().postData()?.includes('"done"') === true && r.ok(),
  );
  await drag(page, card(page, "AC10 카드"), column(page, "done"));
  await expect(column(page, "done")).toContainText("AC10 카드");
  await saved; // the board is optimistic; reload only once the server has the change

  await page.reload();
  await setBoardDate(page, date);
  await expect(column(page, "done")).toContainText("AC10 카드");
  await expect(column(page, "todo")).not.toContainText("AC10 카드");
});

test("AC11: failed save rolls the card back and shows an error", async ({ page, request }) => {
  const date = "2030-02-04";
  await createTodo(request, { title: "AC11 카드", date });
  await page.route("**/api/todos/*", (route) =>
    route.request().method() === "PATCH" ? route.abort("failed") : route.continue(),
  );
  await openBoard(page, date);
  await expect(column(page, "todo")).toContainText("AC11 카드");

  await drag(page, card(page, "AC11 카드"), column(page, "doing"));

  await expect(page.getByRole("alert").filter({ hasText: "상태 저장에 실패해 되돌렸습니다" })).toBeVisible();
  await expect(column(page, "todo")).toContainText("AC11 카드");
  await expect(column(page, "doing")).not.toContainText("AC11 카드");
});

test("AC12: moving a card to done updates weekly progress without reload", async ({ page, request }) => {
  const date = "2030-03-04";
  const plan = await createPlan(request, { title: "AC12 주간", startDate: "2030-03-04", endDate: "2030-03-10" });
  await createTodo(request, { title: "AC12 하나", date, weeklyPlanId: plan.id });
  await createTodo(request, { title: "AC12 둘", date, weeklyPlanId: plan.id });
  await openBoard(page, date);

  const progress = page.getByRole("progressbar", { name: "AC12 주간 진행률" });
  await expect(progress).toHaveAttribute("aria-valuenow", "0");

  await drag(page, card(page, "AC12 하나"), column(page, "done"));
  await expect(progress).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByTestId("plan-progress").filter({ hasText: "AC12 주간" })).toContainText("1/2 완료");

  await page.goto(`/weekly-plans/${plan.id}`);
  await expect(page.getByRole("progressbar", { name: "AC12 주간 진행률" })).toHaveAttribute("aria-valuenow", "50");
});

test("AC15: day / week / year filter shows only todos in that period", async ({ page, request }) => {
  // 2031-03-03 is a Monday.
  await createTodo(request, { title: "AC15 당일", date: "2031-03-03" });
  await createTodo(request, { title: "AC15 같은주", date: "2031-03-05" });
  await createTodo(request, { title: "AC15 같은해", date: "2031-04-12" });
  await createTodo(request, { title: "AC15 다음해", date: "2032-03-03" });
  await openBoard(page, "2031-03-03");

  const board = page.getByTestId("kanban-card");
  const titles = () => board.allInnerTexts().then((t) => t.map((s) => s.split("\n")[0]).sort());

  await expect(board).toHaveCount(1);
  expect(await titles()).toEqual(["AC15 당일"]);

  await page.getByRole("radio", { name: "주간" }).click();
  await expect(page.getByTestId("range")).toHaveText("2031-03-03 ~ 2031-03-09");
  await expect(board).toHaveCount(2);
  expect(await titles()).toEqual(["AC15 같은주", "AC15 당일"]);

  await page.getByRole("radio", { name: "1년" }).click();
  await expect(page.getByTestId("range")).toHaveText("2031-01-01 ~ 2031-12-31");
  await expect(board).toHaveCount(3);
  expect(await titles()).toEqual(["AC15 같은주", "AC15 같은해", "AC15 당일"]);

  await page.getByRole("radio", { name: "일일" }).click();
  await expect(board).toHaveCount(1);
});
