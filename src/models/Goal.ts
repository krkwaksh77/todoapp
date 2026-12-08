import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { ownerScope } from "@/lib/owner-scope";

const GoalSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
    year: { type: Number, required: true, min: 2000, max: 2100 },
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

GoalSchema.index({ year: 1 });
GoalSchema.index({ user_id: 1, year: 1 });
GoalSchema.plugin(ownerScope);

export type GoalDoc = InferSchemaType<typeof GoalSchema>;
export const Goal: Model<GoalDoc> = models.Goal ?? model<GoalDoc>("Goal", GoalSchema);
