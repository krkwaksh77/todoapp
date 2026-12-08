import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { ownerScope } from "@/lib/owner-scope";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const WeeklyPlanSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
    startDate: { type: String, required: true, match: DATE_RE },
    endDate: { type: String, required: true, match: DATE_RE },
    goalId: { type: Schema.Types.ObjectId, ref: "Goal", default: null },
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

WeeklyPlanSchema.index({ goalId: 1 });
WeeklyPlanSchema.index({ startDate: 1 });
WeeklyPlanSchema.index({ user_id: 1, startDate: 1 });
WeeklyPlanSchema.index({ user_id: 1, goalId: 1 });
WeeklyPlanSchema.plugin(ownerScope);

export type WeeklyPlanDoc = InferSchemaType<typeof WeeklyPlanSchema>;
export const WeeklyPlan: Model<WeeklyPlanDoc> =
  models.WeeklyPlan ?? model<WeeklyPlanDoc>("WeeklyPlan", WeeklyPlanSchema);
