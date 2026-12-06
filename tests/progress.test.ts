import { describe, expect, it } from "vitest";
import { averagePercent, makeProgress } from "@/lib/progress";
import { dateString, todoCreateSchema, weeklyPlanCreateSchema } from "@/lib/validation";

describe("progress", () => {
  it("is 0% with no linked todos", () => {
    expect(makeProgress(0, 0)).toEqual({ done: 0, total: 0, percent: 0 });
  });
  it("rounds done/total*100", () => {
    expect(makeProgress(1, 4).percent).toBe(25);
    expect(makeProgress(1, 3).percent).toBe(33);
    expect(makeProgress(2, 3).percent).toBe(67);
    expect(makeProgress(3, 3).percent).toBe(100);
    expect(makeProgress(23, 40).percent).toBe(58);
  });
  it("averages raw goal percents", () => {
    expect(averagePercent([])).toBe(0);
    expect(averagePercent([50, 100])).toBe(75);
    expect(averagePercent([100 / 3, 100 / 3, 100 / 3])).toBe(33);
  });
});

describe("validation", () => {
  it("accepts only real YYYY-MM-DD dates", () => {
    expect(dateString.safeParse("2026-12-06").success).toBe(true);
    expect(dateString.safeParse("2026-02-30").success).toBe(false);
    expect(dateString.safeParse("2026-1-1").success).toBe(false);
  });
  it("rejects blank titles and strips status on create", () => {
    expect(todoCreateSchema.safeParse({ title: "  ", date: "2026-12-06" }).success).toBe(false);
    const ok = todoCreateSchema.parse({ title: "a", date: "2026-12-06", status: "done" });
    expect(ok).not.toHaveProperty("status");
  });
  it("rejects weekly plan ending before it starts", () => {
    const r = weeklyPlanCreateSchema.safeParse({ title: "w", startDate: "2026-12-07", endDate: "2026-12-06" });
    expect(r.success).toBe(false);
  });
});
