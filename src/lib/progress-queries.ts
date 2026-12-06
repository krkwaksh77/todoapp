import { Types } from "mongoose";
import { Todo } from "@/models/Todo";
import { WeeklyPlan } from "@/models/WeeklyPlan";
import { averagePercent, makeProgress, rawPercent, type Progress } from "@/lib/progress";
import { toPlanDTO, type GoalDTO, type WeeklyPlanDTO } from "@/lib/serialize";

/** Counts done/total todos per weekly plan, computed at read time (never stored). */
async function countsByPlan(planIds: Types.ObjectId[]): Promise<Map<string, { done: number; total: number }>> {
  const rows = await Todo.aggregate<{ _id: Types.ObjectId; total: number; done: number }>([
    { $match: { weeklyPlanId: { $in: planIds } } },
    {
      $group: {
        _id: "$weeklyPlanId",
        total: { $sum: 1 },
        done: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } },
      },
    },
  ]);
  return new Map(rows.map((r) => [r._id.toString(), { done: r.done, total: r.total }]));
}

type PlanLean = Parameters<typeof toPlanDTO>[0];

/** Attaches progress to each weekly plan. */
export async function withProgress(plans: PlanLean[]): Promise<WeeklyPlanDTO[]> {
  const counts = await countsByPlan(plans.map((p) => p._id));
  return plans.map((p) => {
    const c = counts.get(p._id.toString()) ?? { done: 0, total: 0 };
    return toPlanDTO(p, makeProgress(c.done, c.total));
  });
}

const rawOf = (p: Progress) => rawPercent(p.done, p.total);

/** Goal progress per goal id: average of linked weekly plans' percents. */
export async function goalProgress(goalIds: Types.ObjectId[]): Promise<Map<string, GoalDTO["progress"]>> {
  const plans = await WeeklyPlan.find({ goalId: { $in: goalIds } }).lean();
  const dtos = await withProgress(plans);
  const byGoal = new Map<string, number[]>();
  for (const p of dtos) {
    const list = byGoal.get(p.goalId!) ?? [];
    list.push(rawOf(p.progress));
    byGoal.set(p.goalId!, list);
  }
  return new Map(
    goalIds.map((id) => {
      const list = byGoal.get(id.toString()) ?? [];
      return [id.toString(), { percent: averagePercent(list), weeklyPlanCount: list.length }];
    }),
  );
}
