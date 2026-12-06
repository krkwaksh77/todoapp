"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import type { TodoDTO, TodoStatus, WeeklyPlanDTO } from "@/lib/client/api";
import { useMoveTodo } from "@/lib/client/hooks";
import { STATUS_LABEL } from "@/components/TodoRow";
import { Empty, ErrorText } from "@/components/ui";

const COLUMNS: TodoStatus[] = ["todo", "doing", "done"];
const DOT: Record<TodoStatus, string> = { todo: "bg-todo", doing: "bg-doing", done: "bg-done" };

export function Board({ todos, plans }: { todos: TodoDTO[]; plans: WeeklyPlanDTO[] }) {
  const move = useMoveTodo();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );
  const planTitle = new Map(plans.map((p) => [p.id, p.title]));

  function onDragEnd({ active, over }: DragEndEvent) {
    const status = over?.id as TodoStatus | undefined;
    const todo = todos.find((t) => t.id === active.id);
    if (!status || !todo || todo.status === status) return;
    move.mutate({ id: todo.id, status });
  }

  return (
    <div className="space-y-3">
      {move.isError && <ErrorText error={new Error(`상태 저장에 실패해 되돌렸습니다: ${move.error.message}`)} />}
      <DndContext id="kanban" sensors={sensors} onDragEnd={onDragEnd}>
        <div className="grid gap-4 md:grid-cols-3">
          {COLUMNS.map((status) => (
            <Column
              key={status}
              status={status}
              todos={todos.filter((t) => t.status === status)}
              planTitle={planTitle}
            />
          ))}
        </div>
      </DndContext>
    </div>
  );
}

function Column({
  status,
  todos,
  planTitle,
}: {
  status: TodoStatus;
  todos: TodoDTO[];
  planTitle: Map<string, string>;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={`${STATUS_LABEL[status]} 컬럼`}
      data-testid={`column-${status}`}
      className={`flex min-h-64 flex-col rounded-xl border bg-paper p-3 transition-colors ${
        isOver ? "border-accent bg-accent/5" : "border-line"
      }`}
    >
      <h2 className="mb-3 flex items-center gap-2 px-1 text-sm font-semibold text-ink">
        <span className={`size-2 rounded-full ${DOT[status]}`} aria-hidden />
        {STATUS_LABEL[status]}
        <span className="ml-auto text-xs font-normal tabular-nums text-muted">{todos.length}</span>
      </h2>
      <ul className="flex flex-1 flex-col gap-2">
        {todos.map((t) => (
          <Card key={t.id} todo={t} planTitle={t.weeklyPlanId ? planTitle.get(t.weeklyPlanId) : undefined} />
        ))}
        {todos.length === 0 && (
          <li>
            <Empty>여기로 끌어다 놓으세요</Empty>
          </li>
        )}
      </ul>
    </section>
  );
}

function Card({ todo, planTitle }: { todo: TodoDTO; planTitle?: string }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: todo.id });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  return (
    <li
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      aria-label={`${todo.title}, ${STATUS_LABEL[todo.status]}`}
      data-testid="kanban-card"
      className={`cursor-grab touch-none rounded-lg border border-line bg-bg px-3 py-2.5 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-accent/50 active:cursor-grabbing ${
        isDragging ? "relative z-20 opacity-90 shadow-lg" : ""
      }`}
    >
      <p className={`text-sm ${todo.status === "done" ? "text-muted line-through" : "text-ink"}`}>{todo.title}</p>
      <p className="mt-1 flex items-center gap-2 text-xs text-muted">
        <span className="tabular-nums">{todo.date}</span>
        <span className="truncate">{planTitle ?? "미연결"}</span>
      </p>
    </li>
  );
}
