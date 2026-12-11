import { z } from "zod";
import { emailField, optionalText, requiredText, websiteField } from "@/lib/forms";

export const clientStatuses = ["invited", "active", "suspended", "archived"] as const;
export type ClientStatus = (typeof clientStatuses)[number];

const name = requiredText(160, "Enter the business name.");
const person = { fullName: requiredText(120, "Enter their name."), email: emailField };

export const newClientSchema = z.object({
  name,
  ...person,
  phone: optionalText(40),
  industry: optionalText(120),
  notes: optionalText(5000),
});

export const profileSchema = z.object({
  name,
  industry: optionalText(120),
  description: optionalText(2000),
  website: websiteField,
  objectives: optionalText(2000),
});
export type Profile = z.infer<typeof profileSchema>;

export const notesSchema = z.object({
  contactName: optionalText(120),
  phone: optionalText(40),
  notes: optionalText(5000),
});

export const invitePersonSchema = z.object({
  ...person,
  // A checkbox sends nothing when it is off.
  canApprove: z
    .literal("on")
    .optional()
    .transform((value) => value === "on"),
});
