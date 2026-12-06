import type { GoalDTO, TodoDTO, WeeklyPlanDTO } from "@/lib/serialize";
import type { TodoStatus } from "@/models/Todo";

export type { GoalDTO, TodoDTO, WeeklyPlanDTO, TodoStatus };
export type WeeklyPlanDetail = WeeklyPlanDTO & { todos: TodoDTO[] };
export type GoalDetail = GoalDTO & { weeklyPlans: WeeklyPlanDTO[] };

export type TodoFilter = {
  date?: string;
  from?: string;
  to?: string;
  weeklyPlanId?: string;
  unlinked?: boolean;
};

async function request<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.json === undefined ? init?.headers : { "content-type": "application/json" },
    body: init?.json === undefined ? init?.body : JSON.stringify(init.json),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `요청 실패 (${res.status})`);
  return data as T;
}

function qs(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== false) sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const api = {
  listTodos: (f: TodoFilter = {}) => request<TodoDTO[]>(`/api/todos${qs(f)}`),
  createTodo: (body: { title: string; date: string; weeklyPlanId: string | null }) =>
    request<TodoDTO>("/api/todos", { method: "POST", json: body }),
  updateTodo: (id: string, body: Partial<Omit<TodoDTO, "id">>) =>
    request<TodoDTO>(`/api/todos/${id}`, { method: "PATCH", json: body }),
  deleteTodo: (id: string) => request<void>(`/api/todos/${id}`, { method: "DELETE" }),

  listPlans: (f: { goalId?: string; year?: number } = {}) => request<WeeklyPlanDTO[]>(`/api/weekly-plans${qs(f)}`),
  getPlan: (id: string) => request<WeeklyPlanDetail>(`/api/weekly-plans/${id}`),
  createPlan: (body: { title: string; startDate: string; endDate: string; goalId: string | null }) =>
    request<WeeklyPlanDTO>("/api/weekly-plans", { method: "POST", json: body }),
  updatePlan: (id: string, body: Partial<{ title: string; startDate: string; endDate: string; goalId: string | null }>) =>
    request<WeeklyPlanDTO>(`/api/weekly-plans/${id}`, { method: "PATCH", json: body }),
  deletePlan: (id: string) => request<void>(`/api/weekly-plans/${id}`, { method: "DELETE" }),

  listGoals: (f: { year?: number } = {}) => request<GoalDTO[]>(`/api/goals${qs(f)}`),
  getGoal: (id: string) => request<GoalDetail>(`/api/goals/${id}`),
  createGoal: (body: { title: string; year: number }) => request<GoalDTO>("/api/goals", { method: "POST", json: body }),
  updateGoal: (id: string, body: Partial<{ title: string; year: number }>) =>
    request<GoalDTO>(`/api/goals/${id}`, { method: "PATCH", json: body }),
  deleteGoal: (id: string) => request<void>(`/api/goals/${id}`, { method: "DELETE" }),
};
