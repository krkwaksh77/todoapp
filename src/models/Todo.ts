import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const TODO_STATUSES = ["todo", "doing", "done"] as const;
export type TodoStatus = (typeof TODO_STATUSES)[number];

const TodoSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    status: { type: String, enum: TODO_STATUSES, default: "todo", required: true },
    weeklyPlanId: { type: Schema.Types.ObjectId, ref: "WeeklyPlan", default: null },
  },
  { timestamps: true },
);

TodoSchema.index({ weeklyPlanId: 1, status: 1 });
TodoSchema.index({ date: 1 });

export type TodoDoc = InferSchemaType<typeof TodoSchema>;
export const Todo: Model<TodoDoc> = models.Todo ?? model<TodoDoc>("Todo", TodoSchema);
