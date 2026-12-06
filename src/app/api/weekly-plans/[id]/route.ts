import { NextResponse } from "next/server";
import { assertId, badRequest, noContent, notFound, readJson, route } from "@/lib/api";
import { withProgress } from "@/lib/progress-queries";
import { assertGoalExists } from "@/lib/refs";
import { toTodoDTO } from "@/lib/serialize";
import { weeklyPlanUpdateSchema } from "@/lib/validation";
import { Todo } from "@/models/Todo";
import { WeeklyPlan } from "@/models/WeeklyPlan";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req: Request, { params }: Ctx) => {
  const id = assertId((await params).id);
  const plan = await WeeklyPlan.findById(id).lean();
  if (!plan) throw notFound("weekly plan");
  const [dto] = await withProgress([plan]);
  const todos = await Todo.find({ weeklyPlanId: plan._id }).sort({ date: 1, createdAt: 1 }).lean();
  return NextResponse.json({ ...dto, todos: todos.map(toTodoDTO) });
});

export const PATCH = route(async (req: Request, { params }: Ctx) => {
  const id = assertId((await params).id);
  const input = await readJson(req, weeklyPlanUpdateSchema);
  const existing = await WeeklyPlan.findById(id).lean();
  if (!existing) throw notFound("weekly plan");
  const startDate = input.startDate ?? existing.startDate;
  const endDate = input.endDate ?? existing.endDate;
  if (endDate < startDate) throw badRequest("endDate must be on or after startDate");
  await assertGoalExists(input.goalId);
  const plan = await WeeklyPlan.findByIdAndUpdate(id, input, { returnDocument: "after", runValidators: true }).lean();
  if (!plan) throw notFound("weekly plan");
  const [dto] = await withProgress([plan]);
  return NextResponse.json(dto);
});

/** Deleting a plan keeps its todos and turns them into unlinked todos. */
export const DELETE = route(async (_req: Request, { params }: Ctx) => {
  const id = assertId((await params).id);
  const res = await WeeklyPlan.findByIdAndDelete(id);
  if (!res) throw notFound("weekly plan");
  await Todo.updateMany({ weeklyPlanId: res._id }, { $set: { weeklyPlanId: null } });
  return noContent();
});
