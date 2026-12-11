import { z } from "zod";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a full email address, like name@company.com."));

const newPassword = z
  .string()
  .min(12, "Use at least 12 characters.")
  // bcrypt ignores everything after 72 bytes.
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Use 72 characters or fewer.");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});
export const emailSchema = z.object({ email });
export const passwordSchema = z.object({ password: newPassword });
export const codeSchema = z.object({
  code: z
    .string()
    .transform((value) => value.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your app.")),
});
export const acceptSchema = z.object({
  token: z.string().min(1).max(100),
  fullName: z.string().trim().min(1, "Enter your name.").max(120, "Use 120 characters or fewer."),
  password: newPassword,
});

export type FormState = {
  error?: string;
  notice?: string;
  fields?: Record<string, string | undefined>;
  values?: Record<string, string>;
};

/** Turns a Zod error into messages per field, keeping non-secret values so nothing is retyped. */
export function invalid(error: z.ZodError, form: FormData): FormState {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[String(issue.path[0])] ??= issue.message;
  return { fields, values: kept(form) };
}

export function kept(form: FormData) {
  const values: Record<string, string> = {};
  for (const name of ["email", "fullName"]) {
    const value = form.get(name);
    if (typeof value === "string") values[name] = value;
  }
  return values;
}
