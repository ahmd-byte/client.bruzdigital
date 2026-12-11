import { z } from "zod";
import { optionalId, optionalText, requiredText } from "@/lib/forms";

export const updateSchema = z.object({
  title: requiredText(160, "Give the update a title."),
  summary: requiredText(3000, "Say what the client should know."),
  milestoneId: optionalId,
  done: optionalText(2000),
  doing: optionalText(2000),
  planned: optionalText(2000),
});

/** The form carries the ID, so pressing Publish twice cannot create two updates. */
export const newUpdateSchema = updateSchema.extend({ id: z.uuid() });
