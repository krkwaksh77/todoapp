import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

// _id is the sha256 hex of the opaque cookie token; the raw token is never stored. Not owner-scoped.
const SessionSchema = new Schema({
  _id: { type: String, required: true },
  user_id: { type: Schema.Types.ObjectId, ref: "User", required: true },
  created_at: { type: Date, default: () => new Date() },
  expires_at: { type: Date, required: true },
});

// MongoDB's TTL monitor removes expired sessions; lookups also check expires_at.
SessionSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export type SessionDoc = InferSchemaType<typeof SessionSchema>;
export const Session: Model<SessionDoc> = models.Session ?? model<SessionDoc>("Session", SessionSchema);
