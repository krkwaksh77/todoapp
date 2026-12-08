"use client";

import Link from "next/link";
import { useState } from "react";
import { usePlans, useTodos } from "@/lib/client/hooks";
import { periodRange, today, type Period } from "@/lib/dates";
import { Board } from "@/components/kanban/Board";
import { TodoForm } from "@/components/TodoForm";
import { ErrorText, PageHeader, ProgressBar, Section, inputCls } from "@/components/ui";

const PERIODS: { value: Period; label: string }[] = [
  { value: "day", label: "일일" },
  { value: "week", label: "주간" },
  { value: "year", label: "1년" },
];

export function BoardPage() {
  const [period, setPeriod] = useState<Period>("day");
  const [anchor, setAnchor] = useState(today);
  const [planId, setPlanId] = useState("");
  const plansQuery = usePlans();
  const plans = plansQuery.data ?? [];
  const plan = plans.find((p) => p.id === planId);

  const range = periodRange(period, anchor || today(), plan ? { from: plan.startDate, to: plan.endDate } : null);
  const todosQuery = useTodos(range);
  const visiblePlans = plans.filter((p) => p.startDate <= range.to && p.endDate >= range.from);

  return (
    <>
      <PageHeader title="칸반 보드">
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="기간 필터" className="flex gap-2">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                type="button"
                role="radio"
                aria-checked={period === p.value}
                onClick={() => setPeriod(p.value)}
                className={`inline-flex min-h-11 items-center rounded-pill px-4 text-sm font-bold transition-colors duration-200 ease-out ${
                  period === p.value ? "bg-ink-deep text-canvas" : "border border-hairline bg-canvas text-ink hover:bg-surface"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {period === "week" && (
            <select aria-label="주간 계획 기준" className={inputCls} value={planId} onChange={(e) => setPlanId(e.target.value)}>
              <option value="">선택일이 속한 주 (월~일)</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}
          {!(period === "week" && plan) && (
            <input aria-label="기준 날짜" type="date" className={inputCls} value={anchor} onChange={(e) => setAnchor(e.target.value)} />
          )}
        </div>
      </PageHeader>

      <p className="mb-4 text-sm text-muted" data-testid="range">
        {range.from === range.to ? range.from : `${range.from} ~ ${range.to}`}
      </p>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <Section title="새 할 일">
            <TodoForm key={anchor} defaultDate={anchor || today()} />
          </Section>
          <ErrorText error={todosQuery.error} />
          <Board todos={todosQuery.data ?? []} plans={plans} />
        </div>

        <aside>
          <Section title="주간 진행률" soft>
            {visiblePlans.length === 0 ? (
              <p className="text-sm text-muted">이 기간에 해당하는 주간 계획이 없습니다.</p>
            ) : (
              <ul className="space-y-4">
                {visiblePlans.map((p) => (
                  <li key={p.id} data-testid="plan-progress">
                    <Link href={`/weekly-plans/${p.id}`} className="text-base font-bold text-primary underline-offset-4 hover:text-primary-deep hover:underline">
                      {p.title}
                    </Link>
                    <p className="mb-2 text-sm text-muted">
                      {p.progress.done}/{p.progress.total} 완료
                    </p>
                    <ProgressBar percent={p.progress.percent} label={`${p.title} 진행률`} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </aside>
      </div>
    </>
  );
}
