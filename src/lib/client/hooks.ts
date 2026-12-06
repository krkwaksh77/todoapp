"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, type TodoDTO, type TodoFilter, type TodoStatus } from "@/lib/client/api";

/** Query keys: every todo change affects todos, weekly progress and goal progress. */
export const keys = {
  todos: (f?: TodoFilter) => (f ? (["todos", f] as const) : (["todos"] as const)),
  plans: (f?: object) => (f ? (["weekly-plans", f] as const) : (["weekly-plans"] as const)),
  plan: (id: string) => ["weekly-plans", "detail", id] as const,
  goals: (f?: object) => (f ? (["goals", f] as const) : (["goals"] as const)),
  goal: (id: string) => ["goals", "detail", id] as const,
};

function invalidateAll(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: keys.todos() }),
    qc.invalidateQueries({ queryKey: keys.plans() }),
    qc.invalidateQueries({ queryKey: keys.goals() }),
  ]);
}

export const useTodos = (f: TodoFilter) => useQuery({ queryKey: keys.todos(f), queryFn: () => api.listTodos(f) });
export const usePlans = (f: { goalId?: string; year?: number } = {}) =>
  useQuery({ queryKey: keys.plans(f), queryFn: () => api.listPlans(f) });
export const usePlan = (id: string) => useQuery({ queryKey: keys.plan(id), queryFn: () => api.getPlan(id) });
export const useGoals = (f: { year?: number } = {}) =>
  useQuery({ queryKey: keys.goals(f), queryFn: () => api.listGoals(f) });
export const useGoal = (id: string) => useQuery({ queryKey: keys.goal(id), queryFn: () => api.getGoal(id) });

/** Wraps a mutation so that every success or failure refreshes all dependent data. */
export function useInvalidatingMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => invalidateAll(qc) });
}

const MOVE_KEY = ["move-todo"];

function setStatusInCache(qc: QueryClient, id: string, status: TodoStatus) {
  qc.setQueriesData<TodoDTO[]>({ queryKey: keys.todos() }, (list) =>
    list?.map((t) => (t.id === id ? { ...t, status } : t)),
  );
}

/**
 * Status change from the kanban board: applied to every cached todo list immediately,
 * rolled back if the server rejects it. Moves share one scope so their requests reach
 * the server in drop order (todo→doing→done can't land as done→doing).
 */
export function useMoveTodo() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: MOVE_KEY,
    scope: { id: "move-todo" },
    mutationFn: ({ id, status }: { id: string; status: TodoStatus }) => api.updateTodo(id, { status }),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: keys.todos() });
      const prev = qc
        .getQueriesData<TodoDTO[]>({ queryKey: keys.todos() })
        .flatMap(([, list]) => list ?? [])
        .find((t) => t.id === id)?.status;
      setStatusInCache(qc, id, status);
      return { prev };
    },
    // Revert only this card, so a failed move can't undo another queued move.
    onError: (_err, { id }, ctx) => {
      if (ctx?.prev) setStatusInCache(qc, id, ctx.prev);
    },
    // Refetch only after the last queued move, so a refetch can't overwrite a later optimistic move.
    onSettled: () => (qc.isMutating({ mutationKey: MOVE_KEY }) === 1 ? invalidateAll(qc) : undefined),
  });
}
