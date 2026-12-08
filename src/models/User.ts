import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

// Field names follow docs/LOGIN.md literally (username, avatar_url). Not owner-scoped.
const UserSchema = new Schema(
  {
    github_id: { type: Number, required: true, unique: true },
    username: { type: String, required: true },
    avatar_url: { type: String, default: "" },
    name: { type: String, default: null },
    last_login_at: { type: Date, default: () => new Date() },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof UserSchema>;
export const User: Model<UserDoc> = models.User ?? model<UserDoc>("User", UserSchema);
