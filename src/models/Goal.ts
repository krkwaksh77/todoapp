import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const GoalSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
    year: { type: Number, required: true, min: 2000, max: 2100 },
  },
  { timestamps: true },
);

GoalSchema.index({ year: 1 });

export type GoalDoc = InferSchemaType<typeof GoalSchema>;
export const Goal: Model<GoalDoc> = models.Goal ?? model<GoalDoc>("Goal", GoalSchema);
