"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, type GoalDTO, type WeeklyPlanDTO } from "@/lib/client/api";
import { useInvalidatingMutation } from "@/lib/client/hooks";
import { addDays, today, weekRange } from "@/lib/dates";
import { GoalSelect } from "@/components/selects";
import { Button, ErrorText, ProgressBar, inputCls } from "@/components/ui";

export function WeeklyPlanForm() {
  const initial = weekRange(today());
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState(initial.from);
  const [endDate, setEndDate] = useState(initial.to);
  const [goalId, setGoalId] = useState<string | null>(null);
  const create = useInvalidatingMutation(api.createPlan);
  const invalidRange = endDate < startDate;

  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate({ title: title.trim(), startDate, endDate, goalId }, { onSuccess: () => setTitle("") });
  }

  return (
    <form onSubmit={submit} className="space-y-2" aria-label="주간 계획 추가">
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="주간 계획 제목"
          className={`${inputCls} min-w-48 flex-1`}
          placeholder="예: 12월 1주차 — 포트폴리오 마감"
          value={title}
          maxLength={100}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          aria-label="시작일"
          type="date"
          className={inputCls}
          value={startDate}
          onChange={(e) => {
            setStartDate(e.target.value);
            if (e.target.value) setEndDate(addDays(e.target.value, 6));
          }}
        />
        <input aria-label="종료일" type="date" className={inputCls} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        <GoalSelect label="연결할 1년 목표" value={goalId} onChange={setGoalId} />
        <Button type="submit" disabled={!title.trim() || invalidRange || create.isPending}>
          추가
        </Button>
      </div>
      {invalidRange && <p className="text-sm text-danger">종료일은 시작일 이후여야 합니다.</p>}
      <ErrorText error={create.error} />
    </form>
  );
}

export function WeeklyPlanItem({ plan, goals }: { plan: WeeklyPlanDTO; goals: GoalDTO[] }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(plan.title);
  const [startDate, setStartDate] = useState(plan.startDate);
  const [endDate, setEndDate] = useState(plan.endDate);
  const update = useInvalidatingMutation((body: Parameters<typeof api.updatePlan>[1]) => api.updatePlan(plan.id, body));
  const remove = useInvalidatingMutation(() => api.deletePlan(plan.id));
  const goal = goals.find((g) => g.id === plan.goalId);

  return (
    <li className="space-y-3 py-4" data-testid="weekly-plan-item">
      {editing ? (
        <div className="flex flex-wrap gap-2">
          <input aria-label="계획 제목 수정" className={`${inputCls} flex-1`} value={title} onChange={(e) => setTitle(e.target.value)} />
          <input aria-label="시작일 수정" type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <input aria-label="종료일 수정" type="date" className={inputCls} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          <Button
            disabled={!title.trim() || endDate < startDate || update.isPending}
            onClick={() => update.mutate({ title: title.trim(), startDate, endDate }, { onSuccess: () => setEditing(false) })}
          >
            저장
          </Button>
          <Button variant="secondary" onClick={() => setEditing(false)}>
            취소
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href={`/weekly-plans/${plan.id}`} className="text-base font-bold text-primary underline-offset-4 hover:text-primary-deep hover:underline">
            {plan.title}
          </Link>
          <span className="text-xs tabular-nums text-muted">
            {plan.startDate} ~ {plan.endDate}
          </span>
          <span className="text-xs text-muted">{goal ? `목표: ${goal.title}` : "목표 미연결"}</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <GoalSelect
              label={`${plan.title} 1년 목표`}
              className="max-w-48 text-sm"
              value={plan.goalId}
              onChange={(goalId) => update.mutate({ goalId })}
            />
            <Button
              variant="ghost"
              onClick={() => {
                setTitle(plan.title);
                setStartDate(plan.startDate);
                setEndDate(plan.endDate);
                setEditing(true);
              }}
            >
              수정
            </Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(undefined)}>
              삭제
            </Button>
          </div>
        </div>
      )}
      <ProgressBar percent={plan.progress.percent} label={`${plan.title} 진행률`} />
      <p className="text-xs text-muted">
        완료 {plan.progress.done} / 전체 {plan.progress.total}
      </p>
      <ErrorText error={update.error ?? remove.error} />
    </li>
  );
}

export function GoalForm() {
  const [title, setTitle] = useState("");
  const [year, setYear] = useState(() => new Date().getFullYear());
  const create = useInvalidatingMutation(api.createGoal);

  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate({ title: title.trim(), year }, { onSuccess: () => setTitle("") });
  }

  return (
    <form onSubmit={submit} className="space-y-2" aria-label="1년 목표 추가">
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="목표 제목"
          className={`${inputCls} min-w-48 flex-1`}
          placeholder="예: 마라톤 완주"
          value={title}
          maxLength={100}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          aria-label="연도"
          type="number"
          min={2000}
          max={2100}
          className={`${inputCls} w-24`}
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        />
        <Button type="submit" disabled={!title.trim() || create.isPending}>
          추가
        </Button>
      </div>
      <ErrorText error={create.error} />
    </form>
  );
}

export function GoalItem({ goal }: { goal: GoalDTO }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(goal.title);
  const [year, setYear] = useState(goal.year);
  const update = useInvalidatingMutation((body: Parameters<typeof api.updateGoal>[1]) => api.updateGoal(goal.id, body));
  const remove = useInvalidatingMutation(() => api.deleteGoal(goal.id));

  return (
    <li className="space-y-3 py-4" data-testid="goal-item">
      {editing ? (
        <div className="flex flex-wrap gap-2">
          <input aria-label="목표 제목 수정" className={`${inputCls} flex-1`} value={title} onChange={(e) => setTitle(e.target.value)} />
          <input aria-label="연도 수정" type="number" className={`${inputCls} w-24`} value={year} onChange={(e) => setYear(Number(e.target.value))} />
          <Button
            disabled={!title.trim() || update.isPending}
            onClick={() => update.mutate({ title: title.trim(), year }, { onSuccess: () => setEditing(false) })}
          >
            저장
          </Button>
          <Button variant="secondary" onClick={() => setEditing(false)}>
            취소
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href={`/goals/${goal.id}`} className="text-base font-bold text-primary underline-offset-4 hover:text-primary-deep hover:underline">
            {goal.title}
          </Link>
          <span className="text-xs tabular-nums text-muted">{goal.year}년</span>
          <span className="text-xs text-muted">주간 계획 {goal.progress.weeklyPlanCount}개</span>
          <div className="ml-auto flex gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setTitle(goal.title);
                setYear(goal.year);
                setEditing(true);
              }}
            >
              수정
            </Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(undefined)}>
              삭제
            </Button>
          </div>
        </div>
      )}
      <ProgressBar percent={goal.progress.percent} label={`${goal.title} 진행률`} />
      <ErrorText error={update.error ?? remove.error} />
    </li>
  );
}
