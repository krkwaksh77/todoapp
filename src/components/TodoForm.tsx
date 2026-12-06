"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/client/api";
import { useInvalidatingMutation } from "@/lib/client/hooks";
import { today } from "@/lib/dates";
import { PlanSelect } from "@/components/selects";
import { Button, ErrorText, inputCls } from "@/components/ui";

export function TodoForm({ defaultDate, defaultPlanId = null }: { defaultDate?: string; defaultPlanId?: string | null }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(defaultDate ?? today());
  const [planId, setPlanId] = useState<string | null>(defaultPlanId);
  const create = useInvalidatingMutation(api.createTodo);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    create.mutate({ title: title.trim(), date, weeklyPlanId: planId }, { onSuccess: () => setTitle("") });
  }

  return (
    <form onSubmit={submit} className="space-y-2" aria-label="할 일 추가">
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="할 일 제목"
          className={`${inputCls} min-w-48 flex-1`}
          placeholder="할 일을 입력하세요"
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input aria-label="할 일 날짜" type="date" className={inputCls} value={date} required onChange={(e) => setDate(e.target.value)} />
        <PlanSelect label="연결할 주간 계획" value={planId} onChange={setPlanId} />
        <Button type="submit" disabled={create.isPending || !title.trim()}>
          추가
        </Button>
      </div>
      <ErrorText error={create.error} />
    </form>
  );
}
