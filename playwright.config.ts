import { defineConfig } from "@playwright/test";

import { testSecrets } from "./tests/e2e/secrets";

const port = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  // The local database and browsers share one machine.
  workers: 2,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}`,
    // Uses the installed browser, so nothing is downloaded. Override in CI.
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "msedge",
    trace: "retain-on-failure",
  },
  // Tests run against a real production build.
  webServer: {
    command: `npm run build && npm run start -- -p ${port}`,
    url: `http://localhost:${port}`,
    env: {
      APP_ENV: "test",
      AI_PROVIDER: "pretend",
      AI_DAILY_BUDGET_USD: "100",
      AI_MAX_CONCURRENT_REQUESTS: "20",
      GITHUB_WEBHOOK_SECRET: testSecrets.webhook,
      JOB_RUNNER_SECRET: testSecrets.jobs,
    },
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
