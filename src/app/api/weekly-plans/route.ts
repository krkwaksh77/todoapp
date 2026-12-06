import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/api";
import { withProgress } from "@/lib/progress-queries";
import { assertGoalExists } from "@/lib/refs";
import { weeklyPlanCreateSchema, weeklyPlanQuerySchema } from "@/lib/validation";
import { WeeklyPlan } from "@/models/WeeklyPlan";

export const GET = route(async (req: Request) => {
  const q = weeklyPlanQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const filter: Record<string, unknown> = {};
  if (q.goalId) filter.goalId = q.goalId;
  if (q.year) filter.startDate = { $gte: `${q.year}-01-01`, $lte: `${q.year}-12-31` };
  const plans = await WeeklyPlan.find(filter).sort({ startDate: 1 }).lean();
  return NextResponse.json(await withProgress(plans));
});

export const POST = route(async (req: Request) => {
  const input = await readJson(req, weeklyPlanCreateSchema);
  await assertGoalExists(input.goalId);
  const plan = await WeeklyPlan.create({ ...input, goalId: input.goalId ?? null });
  const [dto] = await withProgress([plan.toObject()]);
  return NextResponse.json(dto, { status: 201 });
});
