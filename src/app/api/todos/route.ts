import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/api";
import { assertPlanExists } from "@/lib/refs";
import { toTodoDTO } from "@/lib/serialize";
import { todoCreateSchema, todoQuerySchema } from "@/lib/validation";
import { Todo } from "@/models/Todo";

export const GET = route(async (req: Request) => {
  const q = todoQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const filter: Record<string, unknown> = {};
  if (q.date) filter.date = q.date;
  else if (q.from || q.to) {
    filter.date = { ...(q.from && { $gte: q.from }), ...(q.to && { $lte: q.to }) };
  }
  if (q.unlinked === "true") filter.weeklyPlanId = null;
  else if (q.weeklyPlanId) filter.weeklyPlanId = q.weeklyPlanId;
  if (q.status) filter.status = q.status;

  const todos = await Todo.find(filter).sort({ date: 1, createdAt: 1 }).lean();
  return NextResponse.json(todos.map(toTodoDTO));
});

export const POST = route(async (req: Request) => {
  const input = await readJson(req, todoCreateSchema);
  await assertPlanExists(input.weeklyPlanId);
  const todo = await Todo.create({ ...input, weeklyPlanId: input.weeklyPlanId ?? null, status: "todo" });
  return NextResponse.json(toTodoDTO(todo.toObject()), { status: 201 });
});
