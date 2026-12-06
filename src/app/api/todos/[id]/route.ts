import { NextResponse } from "next/server";
import { assertId, noContent, notFound, readJson, route } from "@/lib/api";
import { assertPlanExists } from "@/lib/refs";
import { toTodoDTO } from "@/lib/serialize";
import { todoUpdateSchema } from "@/lib/validation";
import { Todo } from "@/models/Todo";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req: Request, { params }: Ctx) => {
  const id = assertId((await params).id);
  const todo = await Todo.findById(id).lean();
  if (!todo) throw notFound("todo");
  return NextResponse.json(toTodoDTO(todo));
});

export const PATCH = route(async (req: Request, { params }: Ctx) => {
  const id = assertId((await params).id);
  const input = await readJson(req, todoUpdateSchema);
  if (!(await Todo.exists({ _id: id }))) throw notFound("todo");
  await assertPlanExists(input.weeklyPlanId);
  const todo = await Todo.findByIdAndUpdate(id, input, { returnDocument: "after", runValidators: true }).lean();
  if (!todo) throw notFound("todo");
  return NextResponse.json(toTodoDTO(todo));
});

export const DELETE = route(async (_req: Request, { params }: Ctx) => {
  const id = assertId((await params).id);
  const res = await Todo.findByIdAndDelete(id);
  if (!res) throw notFound("todo");
  return noContent();
});
