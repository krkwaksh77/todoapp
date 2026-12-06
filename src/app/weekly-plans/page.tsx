"use client";

import { useGoals, usePlans } from "@/lib/client/hooks";
import { WeeklyPlanForm, WeeklyPlanItem } from "@/components/PlanForms";
import { Empty, ErrorText, PageHeader, Section } from "@/components/ui";

export default function WeeklyPlansPage() {
  const plans = usePlans();
  const goals = useGoals();
  return (
    <>
      <PageHeader title="주간 계획" />
      <div className="space-y-6">
        <Section title="새 주간 계획">
          <WeeklyPlanForm />
        </Section>
        <Section title="주간 계획 목록">
          <ErrorText error={plans.error} />
          {plans.data?.length ? (
            <ul className="divide-y divide-line">
              {plans.data.map((p) => (
                <WeeklyPlanItem key={p.id} plan={p} goals={goals.data ?? []} />
              ))}
            </ul>
          ) : (
            <Empty>아직 주간 계획이 없습니다.</Empty>
          )}
        </Section>
      </div>
    </>
  );
}
