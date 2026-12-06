import { describe, expect, it } from "vitest";
import { addDays, periodRange, weekRange, yearRange } from "@/lib/dates";

describe("dates", () => {
  it("computes Monday–Sunday weeks", () => {
    expect(weekRange("2026-12-06")).toEqual({ from: "2026-11-30", to: "2026-12-06" }); // Sunday
    expect(weekRange("2026-12-07")).toEqual({ from: "2026-12-07", to: "2026-12-13" }); // Monday
    expect(weekRange("2026-12-31")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  });
  it("adds days across month boundaries", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
  });
  it("maps periods to ranges", () => {
    expect(periodRange("day", "2026-12-06")).toEqual({ from: "2026-12-06", to: "2026-12-06" });
    expect(periodRange("year", "2026-12-06")).toEqual(yearRange("2026-12-06"));
    expect(periodRange("week", "2026-12-06", { from: "2026-12-01", to: "2026-12-05" })).toEqual({
      from: "2026-12-01",
      to: "2026-12-05",
    });
  });
});
