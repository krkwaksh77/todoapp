import type { Types } from "mongoose";
import type { Progress } from "@/lib/progress";
import type { TodoStatus } from "@/models/Todo";

/** Wire shapes returned by the API (shared with the client). */
export type TodoDTO = {
  id: string;
  title: string;
  date: string;
  status: TodoStatus;
  weeklyPlanId: string | null;
};

export type WeeklyPlanDTO = {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  goalId: string | null;
  progress: Progress;
};

export type GoalDTO = {
  id: string;
  title: string;
  year: number;
  progress: { percent: number; weeklyPlanCount: number };
};

type IdLike = Types.ObjectId | null | undefined;
const idOrNull = (v: IdLike) => (v ? v.toString() : null);

type TodoLean = { _id: Types.ObjectId; title: string; date: string; status: TodoStatus; weeklyPlanId?: IdLike };
type PlanLean = { _id: Types.ObjectId; title: string; startDate: string; endDate: string; goalId?: IdLike };
type GoalLean = { _id: Types.ObjectId; title: string; year: number };

export const toTodoDTO = (t: TodoLean): TodoDTO => ({
  id: t._id.toString(),
  title: t.title,
  date: t.date,
  status: t.status,
  weeklyPlanId: idOrNull(t.weeklyPlanId),
});

export const toPlanDTO = (p: PlanLean, progress: Progress): WeeklyPlanDTO => ({
  id: p._id.toString(),
  title: p.title,
  startDate: p.startDate,
  endDate: p.endDate,
  goalId: idOrNull(p.goalId),
  progress,
});

export const toGoalDTO = (g: GoalLean, progress: GoalDTO["progress"]): GoalDTO => ({
  id: g._id.toString(),
  title: g.title,
  year: g.year,
  progress,
});
