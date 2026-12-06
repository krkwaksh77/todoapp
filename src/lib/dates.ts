/** Date helpers working on local-time YYYY-MM-DD strings (no timezone drift). */

const pad = (n: number) => String(n).padStart(2, "0");

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseISODate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export const today = () => toISODate(new Date());

export function addDays(s: string, days: number): string {
  const d = parseISODate(s);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Monday–Sunday week containing the date. */
export function weekRange(s: string): { from: string; to: string } {
  const offset = (parseISODate(s).getDay() + 6) % 7;
  const from = addDays(s, -offset);
  return { from, to: addDays(from, 6) };
}

export function yearRange(s: string): { from: string; to: string } {
  const y = s.slice(0, 4);
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

export type Period = "day" | "week" | "year";

type DateRange = { from: string; to: string };

export function periodRange(period: Period, anchor: string, plan?: DateRange | null): DateRange {
  if (period === "day") return { from: anchor, to: anchor };
  if (period === "year") return yearRange(anchor);
  return plan ? { from: plan.from, to: plan.to } : weekRange(anchor);
}
