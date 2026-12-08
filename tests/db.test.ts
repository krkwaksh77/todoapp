import { describe, expect, it } from "vitest";
import { connectDB } from "@/lib/db";
import { Types } from "mongoose";
import { Todo } from "@/models/Todo";
import { asUser } from "./helpers";

describe("db", () => {
  it("reuses the cached connection", async () => {
    expect(await connectDB()).toBe(await connectDB());
  });

  it("round-trips a todo with status defaulting to todo", async () => {
    const found = await asUser(new Types.ObjectId(), async () => {
      const created = await Todo.create({ title: "write tests", date: "2026-12-06" });
      return Todo.findById(created._id).lean();
    });
    expect(found).toMatchObject({ title: "write tests", date: "2026-12-06", status: "todo", weeklyPlanId: null });
  });
});
