import { beforeEach, describe, expect, it } from "vitest";
import type { Types } from "mongoose";
import * as todos from "@/app/api/todos/route";
import * as todo from "@/app/api/todos/[id]/route";
import * as plans from "@/app/api/weekly-plans/route";
import * as plan from "@/app/api/weekly-plans/[id]/route";
import * as goals from "@/app/api/goals/route";
import * as goal from "@/app/api/goals/[id]/route";
import { Todo } from "@/models/Todo";
import { asUser, authHeaders, call, loginAs, setDefaultCookie } from "./helpers";

const MISSING_ID = "64b000000000000000000000";

let ctxUser: Types.ObjectId;
beforeEach(async () => {
  const u = await loginAs("tester", 1);
  setDefaultCookie(u.cookie);
  ctxUser = u.userId;
});

async function createGoal(title = "Ship app", year = 2026) {
  return (await call(goals.POST, { method: "POST", body: { title, year } })).json;
}
async function createPlan(body: Record<string, unknown> = {}) {
  const res = await call(plans.POST, {
    method: "POST",
    body: { title: "Week 49", startDate: "2026-11-30", endDate: "2026-12-06", ...body },
  });
  return res.json;
}
async function createTodo(body: Record<string, unknown> = {}) {
  return (await call(todos.POST, { method: "POST", body: { title: "task", date: "2026-12-06", ...body } })).json;
}
const setStatus = (id: string, status: string) => call(todo.PATCH, { method: "PATCH", id, body: { status } });
const getPlan = async (id: string) => (await call(plan.GET, { id })).json;

describe("todos API", () => {
  it("AC1: creates with status todo by default", async () => {
    const res = await call(todos.POST, { method: "POST", body: { title: "first", date: "2026-12-06" } });
    expect(res.status).toBe(201);
    expect(res.json).toMatchObject({ title: "first", date: "2026-12-06", status: "todo", weeklyPlanId: null });
  });

  it("AC2: rejects invalid input without writing", async () => {
    const cases = [
      { title: "", date: "2026-12-06" },
      { title: "x", date: "12/06/2026" },
      { title: "x", date: "2026-12-06", weeklyPlanId: MISSING_ID },
    ];
    for (const body of cases) {
      const res = await call(todos.POST, { method: "POST", body });
      expect(res.status).toBe(400);
    }
    expect(await asUser(ctxUser, () => Todo.countDocuments())).toBe(0);
  });

  it("filters by date, range, plan, status and unlinked", async () => {
    const p = await createPlan();
    await createTodo({ title: "a", date: "2026-12-01", weeklyPlanId: p.id });
    const b = await createTodo({ title: "b", date: "2026-12-06" });
    await setStatus(b.id, "doing");
    await createTodo({ title: "c", date: "2027-01-02" });

    const titles = async (qs: string) =>
      (await call(todos.GET, { url: `http://test/api/todos?${qs}` })).json.map((t: { title: string }) => t.title);

    expect(await titles("date=2026-12-06")).toEqual(["b"]);
    expect(await titles("from=2026-12-01&to=2026-12-31")).toEqual(["a", "b"]);
    expect(await titles(`weeklyPlanId=${p.id}`)).toEqual(["a"]);
    expect(await titles("unlinked=true")).toEqual(["b", "c"]);
    expect(await titles("status=doing")).toEqual(["b"]);
    expect((await call(todos.GET, { url: "http://test/api/todos?date=bad" })).status).toBe(400);
  });

  it("supports get/update/delete and returns 400/404 for bad ids", async () => {
    const t = await createTodo();
    expect((await call(todo.GET, { id: t.id })).json.title).toBe("task");
    const upd = await call(todo.PATCH, { method: "PATCH", id: t.id, body: { title: "renamed", date: "2026-12-07" } });
    expect(upd.json).toMatchObject({ title: "renamed", date: "2026-12-07" });
    expect((await call(todo.PATCH, { method: "PATCH", id: t.id, body: { status: "nope" } })).status).toBe(400);
    expect((await call(todo.PATCH, { method: "PATCH", id: t.id, body: {} })).status).toBe(400);
    expect((await call(todo.GET, { id: "not-an-id" })).status).toBe(400);
    expect((await call(todo.GET, { id: MISSING_ID })).status).toBe(404);
    expect((await call(todo.DELETE, { method: "DELETE", id: t.id })).status).toBe(204);
    expect((await call(todo.DELETE, { method: "DELETE", id: t.id })).status).toBe(404);
  });
});

describe("weekly progress", () => {
  it("AC3: 1 of 4 done is 25%", async () => {
    const p = await createPlan();
    const ts = [];
    for (let i = 0; i < 4; i++) ts.push(await createTodo({ weeklyPlanId: p.id }));
    await setStatus(ts[0].id, "done");
    await setStatus(ts[1].id, "doing");
    expect((await getPlan(p.id)).progress).toEqual({ done: 1, total: 4, percent: 25 });
  });

  it("AC4: no linked todos is 0%", async () => {
    const p = await createPlan();
    expect(p.progress).toEqual({ done: 0, total: 0, percent: 0 });
    expect((await getPlan(p.id)).progress.percent).toBe(0);
  });

  it("AC5: deleting a done todo recalculates (2/4 -> 1/3 = 33%)", async () => {
    const p = await createPlan();
    const ts = [];
    for (let i = 0; i < 4; i++) ts.push(await createTodo({ weeklyPlanId: p.id }));
    await setStatus(ts[0].id, "done");
    await setStatus(ts[1].id, "done");
    expect((await getPlan(p.id)).progress.percent).toBe(50);
    await call(todo.DELETE, { method: "DELETE", id: ts[0].id });
    expect((await getPlan(p.id)).progress).toEqual({ done: 1, total: 3, percent: 33 });
  });

  it("AC6: moving a todo between plans updates both", async () => {
    const a = await createPlan({ title: "A" });
    const b = await createPlan({ title: "B" });
    const t1 = await createTodo({ weeklyPlanId: a.id });
    await createTodo({ weeklyPlanId: a.id });
    await setStatus(t1.id, "done");
    expect((await getPlan(a.id)).progress.percent).toBe(50);

    await call(todo.PATCH, { method: "PATCH", id: t1.id, body: { weeklyPlanId: b.id } });
    expect((await getPlan(a.id)).progress).toEqual({ done: 0, total: 1, percent: 0 });
    expect((await getPlan(b.id)).progress).toEqual({ done: 1, total: 1, percent: 100 });

    const list = (await call(plans.GET, { url: "http://test/api/weekly-plans" })).json;
    expect(list.map((p: { progress: { percent: number } }) => p.progress.percent)).toEqual([0, 100]);
  });

  it("AC7: unlinking a todo lists it as unlinked", async () => {
    const p = await createPlan();
    const t = await createTodo({ weeklyPlanId: p.id });
    const res = await call(todo.PATCH, { method: "PATCH", id: t.id, body: { weeklyPlanId: null } });
    expect(res.json.weeklyPlanId).toBeNull();
    const unlinked = (await call(todos.GET, { url: "http://test/api/todos?unlinked=true" })).json;
    expect(unlinked.map((x: { id: string }) => x.id)).toEqual([t.id]);
    expect((await getPlan(p.id)).progress.total).toBe(0);
  });

  it("rejects linking a todo to a missing plan on update", async () => {
    const t = await createTodo();
    const res = await call(todo.PATCH, { method: "PATCH", id: t.id, body: { weeklyPlanId: MISSING_ID } });
    expect(res.status).toBe(400);
  });
});

describe("weekly plans & goals", () => {
  it("AC8: deleting a plan unlinks its todos; deleting a goal unlinks its plans", async () => {
    const g = await createGoal();
    const p = await createPlan({ goalId: g.id });
    const t = await createTodo({ weeklyPlanId: p.id });

    expect((await call(plan.DELETE, { method: "DELETE", id: p.id })).status).toBe(204);
    expect((await call(todo.GET, { id: t.id })).json.weeklyPlanId).toBeNull();

    const p2 = await createPlan({ goalId: g.id });
    expect((await call(goal.DELETE, { method: "DELETE", id: g.id })).status).toBe(204);
    expect((await getPlan(p2.id)).goalId).toBeNull();
  });

  it("AC9: rejects endDate before startDate on create and update", async () => {
    const bad = await call(plans.POST, {
      method: "POST",
      body: { title: "w", startDate: "2026-12-07", endDate: "2026-12-06" },
    });
    expect(bad.status).toBe(400);
    const p = await createPlan();
    const upd = await call(plan.PATCH, { method: "PATCH", id: p.id, body: { endDate: "2026-11-01" } });
    expect(upd.status).toBe(400);
  });

  it("links, relinks and unlinks a plan to goals", async () => {
    const g1 = await createGoal("G1");
    const g2 = await createGoal("G2");
    const p = await createPlan({ goalId: g1.id });
    expect(p.goalId).toBe(g1.id);
    expect((await call(plan.PATCH, { method: "PATCH", id: p.id, body: { goalId: g2.id } })).json.goalId).toBe(g2.id);
    expect((await call(plan.PATCH, { method: "PATCH", id: p.id, body: { goalId: null } })).json.goalId).toBeNull();
    expect((await call(plan.PATCH, { method: "PATCH", id: p.id, body: { goalId: MISSING_ID } })).status).toBe(400);
  });

  it("filters plans by goal and year", async () => {
    const g = await createGoal();
    await createPlan({ title: "in", goalId: g.id });
    await createPlan({ title: "next year", startDate: "2027-01-04", endDate: "2027-01-10" });
    const byGoal = (await call(plans.GET, { url: `http://test/api/weekly-plans?goalId=${g.id}` })).json;
    expect(byGoal.map((p: { title: string }) => p.title)).toEqual(["in"]);
    const byYear = (await call(plans.GET, { url: "http://test/api/weekly-plans?year=2027" })).json;
    expect(byYear.map((p: { title: string }) => p.title)).toEqual(["next year"]);
  });

  it("AC13: goal detail lists linked plans with progress", async () => {
    const g = await createGoal();
    const p = await createPlan({ goalId: g.id });
    const t = await createTodo({ weeklyPlanId: p.id });
    await setStatus(t.id, "done");
    const res = await call(goal.GET, { id: g.id });
    expect(res.status).toBe(200);
    expect(res.json.weeklyPlans).toHaveLength(1);
    expect(res.json.weeklyPlans[0]).toMatchObject({ id: p.id, progress: { done: 1, total: 1, percent: 100 } });
  });

  it("AC14: goal progress averages plan percents; none is 0%", async () => {
    const g = await createGoal();
    const empty = await createGoal("empty");
    const half = await createPlan({ goalId: g.id });
    const full = await createPlan({ goalId: g.id });
    const h1 = await createTodo({ weeklyPlanId: half.id });
    await createTodo({ weeklyPlanId: half.id });
    const f1 = await createTodo({ weeklyPlanId: full.id });
    await setStatus(h1.id, "done");
    await setStatus(f1.id, "done");

    expect((await call(goal.GET, { id: g.id })).json.progress).toEqual({ percent: 75, weeklyPlanCount: 2 });
    const list = (await call(goals.GET, { url: "http://test/api/goals?year=2026" })).json;
    const byId = Object.fromEntries(list.map((x: { id: string; progress: unknown }) => [x.id, x.progress]));
    expect(byId[g.id]).toEqual({ percent: 75, weeklyPlanCount: 2 });
    expect(byId[empty.id]).toEqual({ percent: 0, weeklyPlanCount: 0 });
  });

  it("AC14: goal average uses unrounded weekly percents (1/6 and 1/2 -> 33, not 34)", async () => {
    const g = await createGoal();
    const sixth = await createPlan({ goalId: g.id });
    const half = await createPlan({ goalId: g.id });
    for (let i = 0; i < 6; i++) {
      const t = await createTodo({ weeklyPlanId: sixth.id });
      if (i === 0) await setStatus(t.id, "done");
    }
    const h = await createTodo({ weeklyPlanId: half.id });
    await createTodo({ weeklyPlanId: half.id });
    await setStatus(h.id, "done");
    expect((await call(goal.GET, { id: g.id })).json.progress.percent).toBe(33);
  });

  it("validates goals and returns 404 for unknown ids", async () => {
    expect((await call(goals.POST, { method: "POST", body: { title: "", year: 2026 } })).status).toBe(400);
    expect((await call(goals.POST, { method: "POST", body: { title: "x", year: 1999 } })).status).toBe(400);
    const g = await createGoal();
    expect((await call(goal.PATCH, { method: "PATCH", id: g.id, body: { title: "new" } })).json.title).toBe("new");
    expect((await call(goal.GET, { id: MISSING_ID })).status).toBe(404);
    expect((await call(plan.GET, { id: MISSING_ID })).status).toBe(404);
    expect((await call(plan.GET, { id: "zzz" })).status).toBe(400);
  });

  it("rejects malformed JSON bodies", async () => {
    const req = new Request("http://test/api/todos", { method: "POST", headers: authHeaders(), body: "{not json" });
    expect((await todos.POST(req, undefined as never)).status).toBe(400);
  });
});
