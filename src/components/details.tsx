"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useGoal, usePlan } from "@/lib/client/hooks";
import { TodoForm } from "@/components/TodoForm";
import { TodoList } from "@/components/TodoRow";
import { Empty, ErrorText, PageHeader, ProgressBar, Section } from "@/components/ui";

export function WeeklyPlanDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: plan, error, isPending } = usePlan(id);
  if (isPending) return <p className="text-sm text-muted">불러오는 중…</p>;
  if (error || !plan) return <ErrorText error={error ?? new Error("주간 계획을 찾을 수 없습니다.")} />;

  return (
    <>
      <Link href="/weekly-plans" className="text-sm font-bold text-primary underline-offset-4 hover:text-primary-deep hover:underline">
        ← 주간 계획
      </Link>
      <PageHeader title={plan.title}>
        <span className="text-sm tabular-nums text-muted">
          {plan.startDate} ~ {plan.endDate}
        </span>
      </PageHeader>
      <div className="space-y-6">
        <Section title="진행률" aside={<span className="text-xs text-muted">완료 {plan.progress.done} / 전체 {plan.progress.total}</span>}>
          <ProgressBar percent={plan.progress.percent} label={`${plan.title} 진행률`} />
        </Section>
        <Section title="이 계획에 할 일 추가">
          <TodoForm defaultDate={plan.startDate} defaultPlanId={plan.id} />
        </Section>
        <Section title="연결된 할 일">
          {plan.todos.length ? <TodoList todos={plan.todos} /> : <Empty>연결된 할 일이 없습니다.</Empty>}
        </Section>
      </div>
    </>
  );
}

export function GoalDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: goal, error, isPending } = useGoal(id);
  if (isPending) return <p className="text-sm text-muted">불러오는 중…</p>;
  if (error || !goal) return <ErrorText error={error ?? new Error("목표를 찾을 수 없습니다.")} />;

  return (
    <>
      <Link href="/goals" className="text-sm font-bold text-primary underline-offset-4 hover:text-primary-deep hover:underline">
        ← 1년 목표
      </Link>
      <PageHeader title={goal.title}>
        <span className="text-sm tabular-nums text-muted">{goal.year}년</span>
      </PageHeader>
      <div className="space-y-6">
        <Section title="목표 진행률" aside={<span className="text-xs text-muted">주간 계획 {goal.progress.weeklyPlanCount}개 평균</span>}>
          <ProgressBar percent={goal.progress.percent} label={`${goal.title} 진행률`} />
        </Section>
        <Section title="연결된 주간 계획">
          {goal.weeklyPlans.length ? (
            <ul className="divide-y divide-line">
              {goal.weeklyPlans.map((p) => (
                <li key={p.id} className="space-y-2 py-4" data-testid="goal-plan">
                  <div className="flex items-center gap-3">
                    <Link href={`/weekly-plans/${p.id}`} className="text-base font-bold text-primary underline-offset-4 hover:text-primary-deep hover:underline">
                      {p.title}
                    </Link>
                    <span className="text-xs tabular-nums text-muted">
                      {p.startDate} ~ {p.endDate}
                    </span>
                  </div>
                  <ProgressBar percent={p.progress.percent} label={`${p.title} 진행률`} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>연결된 주간 계획이 없습니다. 주간 계획 화면에서 이 목표를 연결하세요.</Empty>
          )}
        </Section>
      </div>
    </>
  );
}
