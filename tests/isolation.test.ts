import mongoose, { Types } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";
import * as todos from "@/app/api/todos/route";
import * as todo from "@/app/api/todos/[id]/route";
import * as plans from "@/app/api/weekly-plans/route";
import * as plan from "@/app/api/weekly-plans/[id]/route";
import * as goals from "@/app/api/goals/route";
import * as goal from "@/app/api/goals/[id]/route";
import { call, loginAs } from "./helpers";

let A: string;
let B: string;
let bUser: Types.ObjectId;
beforeEach(async () => {
  A = (await loginAs("alice", 1)).cookie;
  ({ cookie: B, userId: bUser } = await loginAs("bob", 2));
});

const post = (handler: typeof todos.POST, cookie: string, body: Record<string, unknown>) =>
  call(handler, { method: "POST", cookie, body });
const newPlan = { title: "W", startDate: "2026-11-30", endDate: "2026-12-06" };

describe("user B cannot see or touch user A's data", () => {
  it("B gets 404 on GET, PATCH and DELETE of A's todo; A's todo is unchanged", async () => {
    const t = (await post(todos.POST, A, { title: "secret", date: "2026-12-06" })).json;
    expect((await call(todo.GET, { id: t.id, cookie: B })).status).toBe(404);
    expect((await call(todo.PATCH, { method: "PATCH", id: t.id, cookie: B, body: { title: "pwned" } })).status).toBe(404);
    expect((await call(todo.DELETE, { method: "DELETE", id: t.id, cookie: B })).status).toBe(404);
    expect((await call(todo.GET, { id: t.id, cookie: A })).json).toMatchObject({ title: "secret" });
  });

  it("B's todo list excludes A's todos", async () => {
    await post(todos.POST, A, { title: "a1", date: "2026-12-06" });
    await post(todos.POST, B, { title: "b1", date: "2026-12-06" });
    const titles = async (cookie: string) =>
      (await call(todos.GET, { url: "http://test/api/todos", cookie })).json.map((t: { title: string }) => t.title);
    expect(await titles(B)).toEqual(["b1"]);
    expect(await titles(A)).toEqual(["a1"]);
  });

  it("B cannot see A's weekly plans and goals (404, excluded from lists)", async () => {
    const g = (await post(goals.POST, A, { title: "G", year: 2026 })).json;
    const p = (await post(plans.POST, A, newPlan)).json;
    expect((await call(goal.GET, { id: g.id, cookie: B })).status).toBe(404);
    expect((await call(plan.GET, { id: p.id, cookie: B })).status).toBe(404);
    expect((await call(goals.GET, { url: "http://test/api/goals", cookie: B })).json).toEqual([]);
    expect((await call(plans.GET, { url: "http://test/api/weekly-plans", cookie: B })).json).toEqual([]);
  });

  it("weekly-plan and goal progress count only the caller's own data", async () => {
    const g = (await post(goals.POST, A, { title: "G", year: 2026 })).json;
    const p = (await post(plans.POST, A, { ...newPlan, goalId: g.id })).json;
    const t = (await post(todos.POST, A, { title: "a", date: "2026-12-01", weeklyPlanId: p.id })).json;
    await call(todo.PATCH, { method: "PATCH", id: t.id, cookie: A, body: { status: "done" } });
    // A todo owned by B that (via a raw write the API would reject) points at A's plan must not count.
    await mongoose.connection.db!.collection("todos").insertOne({
      title: "b",
      date: "2026-12-01",
      status: "todo",
      weeklyPlanId: new Types.ObjectId(p.id),
      user_id: bUser,
    });

    expect((await call(plan.GET, { id: p.id, cookie: A })).json.progress).toEqual({ done: 1, total: 1, percent: 100 });
    expect((await call(goal.GET, { id: g.id, cookie: A })).json.progress).toEqual({ percent: 100, weeklyPlanCount: 1 });

    // B's own plan with the same week counts only B's todos.
    const bp = (await post(plans.POST, B, newPlan)).json;
    await post(todos.POST, B, { title: "b2", date: "2026-12-01", weeklyPlanId: bp.id });
    expect((await call(plan.GET, { id: bp.id, cookie: B })).json.progress).toEqual({ done: 0, total: 1, percent: 0 });
    expect((await call(plan.GET, { id: p.id, cookie: A })).json.progress).toEqual({ done: 1, total: 1, percent: 100 });
  });

  it("linking to another user's weekly plan or goal is rejected as nonexistent (400)", async () => {
    const g = (await post(goals.POST, A, { title: "G", year: 2026 })).json;
    const p = (await post(plans.POST, A, newPlan)).json;

    const createTodo = await post(todos.POST, B, { title: "b", date: "2026-12-01", weeklyPlanId: p.id });
    expect(createTodo.status).toBe(400);
    expect(createTodo.json.error).toBe("weeklyPlanId does not exist");

    const bt = (await post(todos.POST, B, { title: "b", date: "2026-12-01" })).json;
    const patchTodo = await call(todo.PATCH, { method: "PATCH", id: bt.id, cookie: B, body: { weeklyPlanId: p.id } });
    expect(patchTodo.status).toBe(400);

    const createPlan = await post(plans.POST, B, { ...newPlan, goalId: g.id });
    expect(createPlan.status).toBe(400);
    expect(createPlan.json.error).toBe("goalId does not exist");

    const bp = (await post(plans.POST, B, newPlan)).json;
    const patchPlan = await call(plan.PATCH, { method: "PATCH", id: bp.id, cookie: B, body: { goalId: g.id } });
    expect(patchPlan.status).toBe(400);

    expect((await call(plan.GET, { id: p.id, cookie: A })).json.progress.total).toBe(0);
  });

  it("deleting B's plan or goal does not unlink A's data", async () => {
    const g = (await post(goals.POST, A, { title: "G", year: 2026 })).json;
    const p = (await post(plans.POST, A, { ...newPlan, goalId: g.id })).json;
    const t = (await post(todos.POST, A, { title: "a", date: "2026-12-01", weeklyPlanId: p.id })).json;
    expect((await call(plan.DELETE, { method: "DELETE", id: p.id, cookie: B })).status).toBe(404);
    expect((await call(goal.DELETE, { method: "DELETE", id: g.id, cookie: B })).status).toBe(404);
    expect((await call(todo.GET, { id: t.id, cookie: A })).json.weeklyPlanId).toBe(p.id);
    expect((await call(plan.GET, { id: p.id, cookie: A })).json.goalId).toBe(g.id);
  });

  it("ignores a client-supplied user_id on create and update", async () => {
    const t = (await post(todos.POST, B, { title: "b", date: "2026-12-01", user_id: "64b000000000000000000001" })).json;
    expect((await call(todo.GET, { id: t.id, cookie: B })).status).toBe(200);
    await call(todo.PATCH, { method: "PATCH", id: t.id, cookie: B, body: { title: "c", user_id: "64b000000000000000000001" } });
    expect((await call(todo.GET, { id: t.id, cookie: B })).json.title).toBe("c");
  });
});
