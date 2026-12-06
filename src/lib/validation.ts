import { z } from "zod";
import { TODO_STATUSES } from "@/models/Todo";

export const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

const objectId = z.string().regex(OBJECT_ID_RE, "invalid id");

/** YYYY-MM-DD that is also a real calendar date. */
export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "invalid calendar date");

const todoTitle = z.string().trim().min(1, "title is required").max(200);
const planTitle = z.string().trim().min(1, "title is required").max(100);
const nonEmpty = (o: object) => Object.keys(o).length > 0;

export const todoCreateSchema = z.object({
  title: todoTitle,
  date: dateString,
  weeklyPlanId: objectId.nullable().optional(),
});

export const todoUpdateSchema = z
  .object({
    title: todoTitle,
    date: dateString,
    status: z.enum(TODO_STATUSES),
    weeklyPlanId: objectId.nullable(),
  })
  .partial()
  .refine(nonEmpty, "no fields to update");

export const weeklyPlanCreateSchema = z
  .object({
    title: planTitle,
    startDate: dateString,
    endDate: dateString,
    goalId: objectId.nullable().optional(),
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: "endDate must be on or after startDate",
    path: ["endDate"],
  });

export const weeklyPlanUpdateSchema = z
  .object({
    title: planTitle,
    startDate: dateString,
    endDate: dateString,
    goalId: objectId.nullable(),
  })
  .partial()
  .refine(nonEmpty, "no fields to update");

export const goalCreateSchema = z.object({
  title: planTitle,
  year: z.number().int().min(2000).max(2100),
});

export const goalUpdateSchema = goalCreateSchema.partial().refine(nonEmpty, "no fields to update");

export const todoQuerySchema = z.object({
  date: dateString.optional(),
  from: dateString.optional(),
  to: dateString.optional(),
  weeklyPlanId: objectId.optional(),
  unlinked: z.enum(["true", "false"]).optional(),
  status: z.enum(TODO_STATUSES).optional(),
});

const year = z.coerce.number().int().min(2000).max(2100);
export const weeklyPlanQuerySchema = z.object({ goalId: objectId.optional(), year: year.optional() });
export const goalQuerySchema = z.object({ year: year.optional() });

