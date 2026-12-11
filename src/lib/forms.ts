import { z } from "zod";

export type FormState = {
  error?: string;
  notice?: string;
  /** A new invitation link. Shown once, because only its hash is stored. */
  link?: string;
  fields?: Record<string, string | undefined>;
  values?: Record<string, string>;
};

export type FormAction = (state: FormState, form: FormData) => Promise<FormState>;

const secret = new Set(["password", "token", "code"]);

/** What was typed, so nothing is retyped after an error. Never secrets. */
export function kept(form: FormData) {
  const values: Record<string, string> = {};
  for (const [name, value] of form) {
    // Names starting with $ are added by React.
    if (typeof value === "string" && !secret.has(name) && !name.startsWith("$")) {
      values[name] = value;
    }
  }
  return values;
}

/** Turns a Zod error into messages per field. */
export function invalid(error: z.ZodError, form: FormData): FormState {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[String(issue.path[0])] ??= issue.message;
  return { fields, values: kept(form) };
}

export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a full email address, like name@company.com."));

export const requiredText = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max, `Use ${max} characters or fewer.`);

/** Blank becomes null, which is how the database stores "not given". */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer.`)
    .transform((value) => value || null);

const badWebsite = "Enter a web address, like company.com.";

export const websiteField = z
  .string()
  .trim()
  .transform((value) => (value && !/^[a-z]+:/i.test(value) ? `https://${value}` : value))
  .pipe(
    z.union(
      [
        z.literal(""),
        z
          .url({ protocol: /^https?$/, hostname: z.regexes.domain, error: badWebsite })
          .max(300, "Use 300 characters or fewer."),
      ],
      badWebsite,
    ),
  )
  .transform((value) => (value ? new URL(value).href : null));

export const optionalDate = z
  .union([z.literal(""), z.iso.date()], "Enter a full date.")
  .transform((value) => value || null);

/** A blank choice becomes null. */
export const optionalId = z.union([z.literal(""), z.uuid()]).transform((value) => value || null);
