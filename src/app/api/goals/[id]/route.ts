import { NextResponse } from "next/server";
import { assertId, noContent, notFound, readJson, route } from "@/lib/api";
import { goalProgress, withProgress } from "@/lib/progress-queries";
import { toGoalDTO } from "@/lib/serialize";
import { goalUpdateSchema } from "@/lib/validation";
import { Goal } from "@/models/Goal";
import { WeeklyPlan } from "@/models/WeeklyPlan";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req: Request, { params }: Ctx) => {
  const id = assertId((await params).id);
  const goal = await Goal.findById(id).lean();
  if (!goal) throw notFound("goal");
  const plans = await withProgress(await WeeklyPlan.find({ goalId: goal._id }).sort({ startDate: 1 }).lean());
  const progress = (await goalProgress([goal._id])).get(goal._id.toString())!;
  return NextResponse.json({ ...toGoalDTO(goal, progress), weeklyPlans: plans });
});

export const PATCH = route(async (req: Request, { params }: Ctx) => {
  const id = assertId((await params).id);
  const input = await readJson(req, goalUpdateSchema);
  const goal = await Goal.findByIdAndUpdate(id, input, { returnDocument: "after", runValidators: true }).lean();
  if (!goal) throw notFound("goal");
  const progress = (await goalProgress([goal._id])).get(goal._id.toString())!;
  return NextResponse.json(toGoalDTO(goal, progress));
});

/** Deleting a goal keeps its weekly plans and unlinks them. */
export const DELETE = route(async (_req: Request, { params }: Ctx) => {
  const id = assertId((await params).id);
  const res = await Goal.findByIdAndDelete(id);
  if (!res) throw notFound("goal");
  await WeeklyPlan.updateMany({ goalId: res._id }, { $set: { goalId: null } });
  return noContent();
});
