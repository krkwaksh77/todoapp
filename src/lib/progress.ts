export type Progress = { done: number; total: number; percent: number };

/** Raw completion ratio in [0, 100]; 0 when nothing is linked. */
export function rawPercent(done: number, total: number): number {
  return total === 0 ? 0 : (done * 100) / total; // done*100 first: 23/40 → 57.5, not 57.4999…
}

/** Weekly progress per PRD: done ÷ total × 100, rounded; 0 linked → 0%. */
export function makeProgress(done: number, total: number): Progress {
  return { done, total, percent: Math.round(rawPercent(done, total)) };
}

/** Goal progress (P1): average of linked weekly plans' raw percents, rounded; none → 0%. */
export function averagePercent(rawPercents: number[]): number {
  if (rawPercents.length === 0) return 0;
  const sum = rawPercents.reduce((a, b) => a + b, 0);
  return Math.round(sum / rawPercents.length);
}
