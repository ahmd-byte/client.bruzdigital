import { z } from "zod";
import { emailField, requiredText } from "@/lib/forms";

const newPassword = z
  .string()
  .min(12, "Use at least 12 characters.")
  // bcrypt ignores everything after 72 bytes.
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Use 72 characters or fewer.");

export const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Enter your password."),
});
export const emailSchema = z.object({ email: emailField });
export const passwordSchema = z.object({ password: newPassword });
export const codeSchema = z.object({
  code: z
    .string()
    .transform((value) => value.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your app.")),
});
export const acceptSchema = z.object({
  token: z.string().min(1).max(100),
  fullName: requiredText(120, "Enter your name."),
  password: newPassword,
});
