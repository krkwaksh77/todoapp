import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import * as todos from "@/app/api/todos/route";
import * as todo from "@/app/api/todos/[id]/route";
import * as plans from "@/app/api/weekly-plans/route";
import * as plan from "@/app/api/weekly-plans/[id]/route";
import * as goals from "@/app/api/goals/route";
import * as goal from "@/app/api/goals/[id]/route";
import * as me from "@/app/api/me/route";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { Session } from "@/models/Session";
import { asUser, call, loginAs, setDefaultCookie } from "./helpers";
import { Todo } from "@/models/Todo";

const ID = "64b000000000000000000000";
const HANDLERS = [
  ["GET /api/todos", todos.GET, "GET"],
  ["POST /api/todos", todos.POST, "POST"],
  ["GET /api/todos/:id", todo.GET, "GET"],
  ["PATCH /api/todos/:id", todo.PATCH, "PATCH"],
  ["DELETE /api/todos/:id", todo.DELETE, "DELETE"],
  ["GET /api/weekly-plans", plans.GET, "GET"],
  ["POST /api/weekly-plans", plans.POST, "POST"],
  ["GET /api/weekly-plans/:id", plan.GET, "GET"],
  ["PATCH /api/weekly-plans/:id", plan.PATCH, "PATCH"],
  ["DELETE /api/weekly-plans/:id", plan.DELETE, "DELETE"],
  ["GET /api/goals", goals.GET, "GET"],
  ["POST /api/goals", goals.POST, "POST"],
  ["GET /api/goals/:id", goal.GET, "GET"],
  ["PATCH /api/goals/:id", goal.PATCH, "PATCH"],
  ["DELETE /api/goals/:id", goal.DELETE, "DELETE"],
  ["GET /api/me", me.GET, "GET"],
] as const;

const apiDir = fileURLToPath(new URL("../src/app/api", import.meta.url));

describe("route() authentication", () => {
  it("the table lists every exported API handler (16)", () => {
    const files = readdirSync(apiDir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts"));
    expect(files).toHaveLength(6 + 1);
    const exported = [todos, todo, plans, plan, goals, goal, me].reduce((n, m) => n + Object.keys(m).length, 0);
    expect(exported).toBe(16);
    expect(HANDLERS).toHaveLength(16);
  });

  describe.each(HANDLERS)("%s", (_name, handler, method) => {
    const body = method === "GET" || method === "DELETE" ? undefined : { title: "x" };

    it("returns 401 JSON without a session cookie", async () => {
      const res = await call(handler, { method, id: ID, body, cookie: null });
      expect(res.status).toBe(401);
      expect(res.json).toEqual({ error: "unauthorized" });
      expect(res.headers.get("set-cookie")).toMatch(new RegExp(`^${SESSION_COOKIE}=;.*Max-Age=0`, "i"));
    });

    it("returns 401 with an unknown session id", async () => {
      const res = await call(handler, { method, id: ID, body, cookie: `${SESSION_COOKIE}=forged` });
      expect(res.status).toBe(401);
      expect(res.json).toEqual({ error: "unauthorized" });
    });

    it("returns 401 with an expired session", async () => {
      const { cookie } = await loginAs("old", 7);
      await Session.updateMany({}, { expires_at: new Date(Date.now() - 1000) });
      const res = await call(handler, { method, id: ID, body, cookie });
      expect(res.status).toBe(401);
    });
  });

  it("GET /api/me returns the caller's username and avatar_url", async () => {
    const { cookie } = await loginAs("alice", 1001);
    const res = await call(me.GET, { cookie });
    expect(res.status).toBe(200);
    expect(res.json).toEqual({ username: "alice", avatar_url: "https://avatars.example/1001" });
  });

  it("stores only the sha256 of the session token", async () => {
    const { cookie } = await loginAs("alice", 1001);
    const token = cookie.split("=")[1];
    const [session] = await Session.find().lean();
    expect(session._id).toMatch(/^[0-9a-f]{64}$/);
    expect(session._id).not.toBe(token);
  });

  it("issues a new session id on every login", async () => {
    const first = await loginAs("alice", 1001);
    const second = await loginAs("alice", 1001);
    expect(second.cookie).not.toBe(first.cookie);
  });
});

describe("route() Origin check for mutations", () => {
  let user: Awaited<ReturnType<typeof loginAs>>;
  beforeEach(async () => {
    user = await loginAs("alice", 1001);
    setDefaultCookie(user.cookie);
  });
  const newTodo = { title: "t", date: "2026-12-06" };
  const count = () => asUser(user.userId, () => Todo.countDocuments());

  it("accepts a mutation from the APP_URL origin", async () => {
    const res = await call(todos.POST, { method: "POST", body: newTodo, origin: "http://test" });
    expect(res.status).toBe(201);
    expect(await count()).toBe(1);
  });

  it("rejects a foreign Origin with 403 and writes nothing", async () => {
    const res = await call(todos.POST, { method: "POST", body: newTodo, origin: "http://evil.example" });
    expect(res.status).toBe(403);
    expect(res.json).toEqual({ error: "forbidden" });
    expect(await count()).toBe(0);
  });

  it("rejects a mutation without an Origin header with 403", async () => {
    const res = await call(todos.POST, { method: "POST", body: newTodo, origin: null });
    expect(res.status).toBe(403);
    expect(await count()).toBe(0);
  });

  it("rejects PATCH and DELETE from a foreign origin", async () => {
    const t = (await call(todos.POST, { method: "POST", body: newTodo })).json;
    const foreign = "http://localhost:3001";
    expect((await call(todo.PATCH, { method: "PATCH", id: t.id, body: { title: "x" }, origin: foreign })).status).toBe(403);
    expect((await call(todo.DELETE, { method: "DELETE", id: t.id, origin: foreign })).status).toBe(403);
    expect((await call(todo.GET, { id: t.id })).json.title).toBe("t");
  });

  it("does not require Origin for GET", async () => {
    expect((await call(todos.GET, { origin: null })).status).toBe(200);
  });
});
