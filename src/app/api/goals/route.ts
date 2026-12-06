import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/api";
import { goalProgress } from "@/lib/progress-queries";
import { toGoalDTO } from "@/lib/serialize";
import { goalCreateSchema, goalQuerySchema } from "@/lib/validation";
import { Goal } from "@/models/Goal";

export const GET = route(async (req: Request) => {
  const q = goalQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const goals = await Goal.find(q.year ? { year: q.year } : {}).sort({ year: 1, createdAt: 1 }).lean();
  const progress = await goalProgress(goals.map((g) => g._id));
  return NextResponse.json(goals.map((g) => toGoalDTO(g, progress.get(g._id.toString())!)));
});

export const POST = route(async (req: Request) => {
  const input = await readJson(req, goalCreateSchema);
  const goal = await Goal.create(input);
  return NextResponse.json(toGoalDTO(goal.toObject(), { percent: 0, weeklyPlanCount: 0 }), { status: 201 });
});
