import { Goal } from "@/models/Goal";
import { WeeklyPlan } from "@/models/WeeklyPlan";
import { badRequest } from "@/lib/api";

/** Rejects links to weekly plans / goals that do not exist (prevents dangling references). */
export async function assertPlanExists(id: string | null | undefined) {
  if (id && !(await WeeklyPlan.exists({ _id: id }))) throw badRequest("weeklyPlanId does not exist");
}

export async function assertGoalExists(id: string | null | undefined) {
  if (id && !(await Goal.exists({ _id: id }))) throw badRequest("goalId does not exist");
}
