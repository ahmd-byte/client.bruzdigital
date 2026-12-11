import next from "eslint-config-next";
import typescript from "eslint-config-next/typescript";

const config = [
  ...next,
  ...typescript,
  { ignores: [".next/", ".claude/", "playwright-report/", "test-results/", "next-env.d.ts"] },
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: { "@typescript-eslint/no-explicit-any": "error" },
  },
  {
    // This key bypasses row security. Who may use it, and why: SECURITY.md section 5.
    files: ["src/**/*.ts", "src/**/*.tsx"],
    ignores: [
      "src/features/drafts/write.ts",
      "src/features/github/ingest.ts",
      "src/features/github/process.ts",
      "src/features/invitations/service.ts",
      "src/features/notifications/send.ts",
      "src/lib/jobs/run.ts",
      "src/lib/rate-limit.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["**/supabase/admin"], message: "Use createClient instead." }] },
      ],
    },
  },
];

export default config;
