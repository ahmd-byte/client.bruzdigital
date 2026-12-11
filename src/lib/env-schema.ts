import { z } from "zod";

/** `.env` files give "" for blank entries; treat those as absent. */
const optional = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

const flag = z
  .enum(["true", "false", ""])
  .default("false")
  .transform((value) => value === "true");

const schema = z
  .object({
    APP_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
    NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),

    NEXT_PUBLIC_SUPABASE_URL: optional,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optional,
    SUPABASE_SECRET_KEY: optional,

    GITHUB_APP_ID: optional,
    GITHUB_APP_PRIVATE_KEY: optional,
    GITHUB_WEBHOOK_SECRET: optional,

    EMAIL_PROVIDER: z.enum(["console", "resend"]).default("console"),
    EMAIL_DELIVERY_ENABLED: flag,
    EMAIL_FROM_ADDRESS: optional,
    RESEND_API_KEY: optional,

    JOB_RUNNER_SECRET: optional,
  })
  .superRefine((env, ctx) => {
    const reject = (key: keyof typeof env, message: string) =>
      ctx.addIssue({ code: "custom", path: [key], message });
    const need = (keys: (keyof typeof env)[], message: string) =>
      keys.filter((key) => !env[key]).forEach((key) => reject(key, message));

    if (env.APP_ENV === "staging" || env.APP_ENV === "production") {
      need(
        [
          "NEXT_PUBLIC_SUPABASE_URL",
          "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
          "SUPABASE_SECRET_KEY",
          "JOB_RUNNER_SECRET",
        ],
        `required when APP_ENV is ${env.APP_ENV}`,
      );
      if (!env.NEXT_PUBLIC_APP_URL.startsWith("https://")) {
        reject("NEXT_PUBLIC_APP_URL", "must use https");
      }
    }

    // Receiving events needs only the webhook secret.
    if (env.GITHUB_APP_ID || env.GITHUB_APP_PRIVATE_KEY) {
      need(
        ["GITHUB_APP_ID", "GITHUB_APP_PRIVATE_KEY", "GITHUB_WEBHOOK_SECRET"],
        "set all GitHub App values, or none",
      );
    }

    if (env.EMAIL_DELIVERY_ENABLED) {
      if (env.EMAIL_PROVIDER !== "resend") {
        reject("EMAIL_PROVIDER", "must be resend when email delivery is enabled");
      }
      need(["RESEND_API_KEY", "EMAIL_FROM_ADDRESS"], "required when email delivery is enabled");
    }

    for (const key of ["JOB_RUNNER_SECRET", "GITHUB_WEBHOOK_SECRET"] as const) {
      const value = env[key];
      if (value && value.length < 32) reject(key, "must be at least 32 characters");
    }
  });

export type Env = z.infer<typeof schema>;

/** Throws a readable error that names the bad variables but never prints their values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  // Defaulting to development on a live server would expose previews and skip the checks above.
  if (source.NODE_ENV === "production" && !source.APP_ENV) {
    throw new Error(
      "Invalid environment configuration:\n  APP_ENV: required in a production build",
    );
  }
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const lines = result.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Invalid environment configuration:\n${lines.join("\n")}`);
}
