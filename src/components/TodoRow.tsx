"use client";

import { useState } from "react";
import { api, type TodoDTO, type TodoStatus } from "@/lib/client/api";
import { useInvalidatingMutation } from "@/lib/client/hooks";
import { PlanSelect } from "@/components/selects";
import { Button, ErrorText, inputCls } from "@/components/ui";

export const STATUS_LABEL: Record<TodoStatus, string> = { todo: "할 일", doing: "진행 중", done: "완료" };

/** One todo with inline edit of title, date, status and weekly plan link, plus delete. */
export function TodoRow({ todo }: { todo: TodoDTO }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(todo.title);
  const [date, setDate] = useState(todo.date);
  const update = useInvalidatingMutation((body: Parameters<typeof api.updateTodo>[1]) => api.updateTodo(todo.id, body));
  const remove = useInvalidatingMutation(() => api.deleteTodo(todo.id));

  function save() {
    update.mutate({ title: title.trim(), date }, { onSuccess: () => setEditing(false) });
  }

  return (
    <li className="space-y-2 py-2.5" data-testid="todo-row">
      <div className="flex flex-wrap items-center gap-2">
        {editing ? (
          <>
            <input aria-label="제목 수정" className={`${inputCls} min-w-40 flex-1`} value={title} onChange={(e) => setTitle(e.target.value)} />
            <input aria-label="날짜 수정" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
            <Button onClick={save} disabled={!title.trim() || update.isPending}>
              저장
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              취소
            </Button>
          </>
        ) : (
          <>
            <span className={`flex-1 text-sm ${todo.status === "done" ? "text-muted line-through" : "text-ink"}`}>{todo.title}</span>
            <span className="text-xs tabular-nums text-muted">{todo.date}</span>
            <select
              aria-label={`${todo.title} 상태`}
              className={`${inputCls} h-8 text-xs`}
              value={todo.status}
              onChange={(e) => update.mutate({ status: e.target.value as TodoStatus })}
            >
              {(Object.keys(STATUS_LABEL) as TodoStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <PlanSelect
              label={`${todo.title} 주간 계획`}
              className="h-8 max-w-52 text-xs"
              value={todo.weeklyPlanId}
              onChange={(weeklyPlanId) => update.mutate({ weeklyPlanId })}
            />
            <Button
              variant="ghost"
              className="h-8"
              onClick={() => {
                setTitle(todo.title);
                setDate(todo.date);
                setEditing(true);
              }}
            >
              수정
            </Button>
            <Button variant="danger" className="h-8" onClick={() => remove.mutate(undefined)} disabled={remove.isPending}>
              삭제
            </Button>
          </>
        )}
      </div>
      <ErrorText error={update.error ?? remove.error} />
    </li>
  );
}

export function TodoList({ todos }: { todos: TodoDTO[] }) {
  return (
    <ul className="divide-y divide-line">
      {todos.map((t) => (
        <TodoRow key={t.id} todo={t} />
      ))}
    </ul>
  );
}
