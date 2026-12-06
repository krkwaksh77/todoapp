import { Suspense } from "react";
import { WeeklyPlanDetail } from "@/components/details";

export default function WeeklyPlanPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">불러오는 중…</p>}>
      <WeeklyPlanDetail />
    </Suspense>
  );
}
