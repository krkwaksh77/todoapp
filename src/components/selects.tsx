"use client";

import { useGoals, usePlans } from "@/lib/client/hooks";
import { inputCls } from "@/components/ui";

type SelectProps = {
  value: string | null;
  onChange: (id: string | null) => void;
  label: string;
  className?: string;
};

/** Weekly plan picker; empty value means "not linked". */
export function PlanSelect({ value, onChange, label, className = "" }: SelectProps) {
  const { data: plans = [] } = usePlans();
  return (
    <select
      aria-label={label}
      className={`${inputCls} ${className}`}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">주간 계획 연결 안 함</option>
      {plans.map((p) => (
        <option key={p.id} value={p.id}>
          {p.title} ({p.startDate.slice(5)}~{p.endDate.slice(5)})
        </option>
      ))}
    </select>
  );
}

/** Yearly goal picker; empty value means "not linked". */
export function GoalSelect({ value, onChange, label, className = "" }: SelectProps) {
  const { data: goals = [] } = useGoals();
  return (
    <select
      aria-label={label}
      className={`${inputCls} ${className}`}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">1년 목표 연결 안 함</option>
      {goals.map((g) => (
        <option key={g.id} value={g.id}>
          {g.year} · {g.title}
        </option>
      ))}
    </select>
  );
}
