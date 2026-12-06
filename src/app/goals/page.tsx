"use client";

import { useState } from "react";
import { useGoals } from "@/lib/client/hooks";
import { GoalForm, GoalItem } from "@/components/PlanForms";
import { Empty, ErrorText, PageHeader, Section, inputCls } from "@/components/ui";

export default function GoalsPage() {
  const [year, setYear] = useState<number | "">("");
  const goals = useGoals(year === "" ? {} : { year });
  return (
    <>
      <PageHeader title="1년 목표">
        <input
          aria-label="연도 필터"
          type="number"
          placeholder="전체 연도"
          min={2000}
          max={2100}
          className={`${inputCls} w-32`}
          value={year}
          onChange={(e) => setYear(e.target.value ? Number(e.target.value) : "")}
        />
      </PageHeader>
      <div className="space-y-6">
        <Section title="새 1년 목표">
          <GoalForm />
        </Section>
        <Section title="목표 목록" aside={<span className="text-xs text-muted">진행률 = 연결된 주간 계획 진행률 평균</span>}>
          <ErrorText error={goals.error} />
          {goals.data?.length ? (
            <ul className="divide-y divide-line">
              {goals.data.map((g) => (
                <GoalItem key={g.id} goal={g} />
              ))}
            </ul>
          ) : (
            <Empty>아직 1년 목표가 없습니다.</Empty>
          )}
        </Section>
      </div>
    </>
  );
}
