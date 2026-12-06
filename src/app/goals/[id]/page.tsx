import { Suspense } from "react";
import { GoalDetail } from "@/components/details";

export default function GoalPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">불러오는 중…</p>}>
      <GoalDetail />
    </Suspense>
  );
}
