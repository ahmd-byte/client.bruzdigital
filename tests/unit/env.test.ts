import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env-schema";

const production = {
  APP_ENV: "production",
  NEXT_PUBLIC_APP_URL: "https://portal.example.test",
  NEXT_PUBLIC_SUPABASE_URL: "https://db.example.test",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable",
  SUPABASE_SECRET_KEY: "secret",
  JOB_RUNNER_SECRET: "x".repeat(32),
};

const errorFrom = (source: Record<string, string>) => {
  try {
    parseEnv(source);
  } catch (error) {
    return String(error);
  }
  return "no error";
};

describe("parseEnv", () => {
  it("starts in development with nothing configured, and sends no email", () => {
    const env = parseEnv({});
    expect(env.APP_ENV).toBe("development");
    expect(env.EMAIL_DELIVERY_ENABLED).toBe(false);
  });

  it("treats blank entries as absent", () => {
    const env = parseEnv({ RESEND_API_KEY: "  ", EMAIL_DELIVERY_ENABLED: "" });
    expect(env.RESEND_API_KEY).toBeUndefined();
  });

  it("accepts a complete production configuration", () => {
    expect(errorFrom(production)).toBe("no error");
  });

  it.each([
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "JOB_RUNNER_SECRET",
  ])("refuses production without %s", (key) => {
    expect(errorFrom({ ...production, [key]: "" })).toContain(key);
  });

  it("refuses production over plain http", () => {
    expect(errorFrom({ ...production, NEXT_PUBLIC_APP_URL: "http://x.test" })).toContain("https");
  });

  it("refuses an unknown environment name instead of guessing", () => {
    expect(errorFrom({ APP_ENV: "prod" })).toContain("APP_ENV");
  });

  it("refuses a production build that does not say where it is running", () => {
    expect(errorFrom({ NODE_ENV: "production" })).toContain("APP_ENV");
  });

  it("refuses a half-configured GitHub App", () => {
    expect(errorFrom({ GITHUB_APP_ID: "1" })).toContain("GITHUB_WEBHOOK_SECRET");
  });

  it("refuses email delivery without a provider", () => {
    expect(errorFrom({ EMAIL_DELIVERY_ENABLED: "true" })).toContain("RESEND_API_KEY");
  });

  it("refuses a short job secret without printing it", () => {
    const error = errorFrom({ JOB_RUNNER_SECRET: "hunter2" });
    expect(error).toContain("32 characters");
    expect(error).not.toContain("hunter2");
  });
});
