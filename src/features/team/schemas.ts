import { z } from "zod";
import { emailField, optionalText, requiredText } from "@/lib/forms";

export const roleNames = { staff: "Staff", super_admin: "Super admin" } as const;

const role = z.enum(["super_admin", "staff"], "Choose a role.");

export const inviteStaffSchema = z.object({
  fullName: requiredText(120, "Enter their name."),
  email: emailField,
  jobTitle: optionalText(120),
  role,
});

export const editStaffSchema = z.object({ jobTitle: optionalText(120), role });
