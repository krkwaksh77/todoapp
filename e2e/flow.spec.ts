import { expect, test } from "@playwright/test";

// PRD user flow 1–3, 7–8 through the UI: goal → weekly plan → todo, then the goal page lists the plan.
test("goal → weekly plan → todo linking through the UI", async ({ page }) => {
  await page.goto("/goals");
  await page.getByLabel("목표 제목", { exact: true }).fill("E2E 목표");
  await page.getByLabel("연도", { exact: true }).fill("2033");
  await page.getByRole("button", { name: "추가" }).click();
  await expect(page.getByTestId("goal-item").filter({ hasText: "E2E 목표" })).toBeVisible();

  await page.goto("/weekly-plans");
  await page.getByLabel("주간 계획 제목").fill("E2E 주간");
  await page.getByLabel("시작일", { exact: true }).fill("2033-01-03");
  await expect(page.getByLabel("종료일", { exact: true })).toHaveValue("2033-01-09");
  await page.getByLabel("연결할 1년 목표").selectOption({ label: "2033 · E2E 목표" });
  await page.getByRole("button", { name: "추가" }).click();
  const item = page.getByTestId("weekly-plan-item").filter({ hasText: "E2E 주간" });
  await expect(item).toContainText("목표: E2E 목표");

  await item.getByRole("link", { name: "E2E 주간" }).click();
  await page.getByLabel("할 일 제목").fill("E2E 할 일");
  await page.getByRole("button", { name: "추가" }).click();
  const row = page.getByTestId("todo-row").filter({ hasText: "E2E 할 일" });
  await expect(row).toBeVisible();
  await row.getByLabel("E2E 할 일 상태").selectOption("done");
  await expect(page.getByRole("progressbar", { name: "E2E 주간 진행률" })).toHaveAttribute("aria-valuenow", "100");

  await page.goto("/goals");
  await page.getByTestId("goal-item").filter({ hasText: "E2E 목표" }).getByRole("link").click();
  await expect(page.getByTestId("goal-plan").filter({ hasText: "E2E 주간" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "E2E 목표 진행률" })).toHaveAttribute("aria-valuenow", "100");

  // Unlink the todo: it shows up in the unlinked section and the plan drops to 0 todos.
  await page.goto("/todos");
  await page.getByLabel("날짜 선택").fill("2033-01-03");
  await page.getByTestId("todo-row").filter({ hasText: "E2E 할 일" }).first().getByLabel("E2E 할 일 주간 계획").selectOption("");
  await expect(page.getByRole("region", { name: "미연결 할 일" })).toContainText("E2E 할 일");
});
