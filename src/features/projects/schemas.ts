import { z } from "zod";
import { optionalDate, optionalId, optionalText, requiredText } from "@/lib/forms";
import { projectStatuses } from "./rules";

const fields = {
  name: requiredText(160, "Enter the project name."),
  type: requiredText(80, "Choose a type."),
  description: optionalText(2000),
  startDate: optionalDate,
  targetDate: optionalDate,
};

type Dates = { startDate: string | null; targetDate: string | null };
const inOrder = ({ startDate, targetDate }: Dates) =>
  !startDate || !targetDate || targetDate >= startDate;
const wrongOrder = { path: ["targetDate"], error: "This must be on or after the start date." };

export const newProjectSchema = z
  .object({
    ...fields,
    organisationId: z.uuid("Choose a client."),
    leadId: z.uuid("Choose a lead."),
    templateId: optionalId,
  })
  .refine(inOrder, wrongOrder);

export const projectSchema = z.object(fields).refine(inOrder, wrongOrder);

export const statusSchema = z.object({
  status: z.enum(projectStatuses, "Choose a status."),
});

export const progressSchema = z.object({
  status: z.enum(["not_started", "in_progress", "completed"], "Choose a status."),
  completion: z.coerce
    .number("Enter a number from 0 to 100.")
    .int("Use a whole number.")
    .min(0, "Enter a number from 0 to 100.")
    .max(100, "Enter a number from 0 to 100."),
});

const weight = z
  .int("Weights must be whole numbers.")
  .min(0, "Weights must be from 0 to 100.")
  .max(100, "Weights must be from 0 to 100.");

/** The plan editor sends its rows as JSON. Names and weights are checked again by the database. */
export const planSchema = z
  .array(
    z
      .object({
        id: z.uuid().nullable(),
        name: requiredText(120, "Every milestone needs a name."),
        description: optionalText(1000),
        weight,
        startDate: optionalDate,
        targetDate: optionalDate,
        clientVisible: z.boolean(),
      })
      .refine(inOrder, "A milestone’s target date is before its start date."),
  )
  .max(30, "Use 30 milestones or fewer.");
export type Plan = z.infer<typeof planSchema>;

export const templatePlanSchema = z
  .array(z.object({ name: requiredText(120, "Every milestone needs a name."), weight }))
  .min(1, "Add at least one milestone.")
  .max(30, "Use 30 milestones or fewer.");

/** Parses the editor's JSON without throwing on nonsense. */
export function readPlan<T>(schema: z.ZodType<T>, value: FormDataEntryValue | null) {
  let data: unknown;
  try {
    data = JSON.parse(String(value));
  } catch {
    data = undefined;
  }
  const result = schema.safeParse(data);
  return result.success
    ? { plan: result.data }
    : { error: result.error.issues[0]?.message ?? "Check the milestones." };
}
