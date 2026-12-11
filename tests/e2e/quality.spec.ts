import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, admin, becomeAdmin, PASSWORD } from "./helpers";
import { newRepository, push, seedProject, unique } from "./portal";
import { testSecrets } from "./secrets";

test.beforeEach(({ context }) => context.setExtraHTTPHeaders({ "x-forwarded-for": randomUUID() }));

const HOUR = 3_600_000;
async function pretendLastSeen(page: Page, hours: number) {
  // Links being fetched ahead of time also count as being here.
  await page.waitForLoadState("networkidle");
  await page
    .context()
    .addCookies([
      { name: "seen", value: String(Date.now() - hours * HOUR), url: "http://localhost:3100" },
    ]);
}
const sessions = async (page: Page) =>
  (await page.context().cookies()).filter(
    ({ name, value }) => name.startsWith("sb-") && value !== "",
  );

test("staff are signed out after 8 hours away, and can come back", async ({ page }) => {
  await becomeAdmin(page);
  await pretendLastSeen(page, 7);
  await page.goto("/admin");
  await expect(page).toHaveURL("/admin");
  const before = await sessions(page);
  await pretendLastSeen(page, 9);
  await page.goto("/admin");
  await expect(page).toHaveURL("/sign-in");
  expect(await sessions(page)).toEqual([]);
  expect(before.length).toBeGreaterThan(0);
});

test("clients stay signed in for a week", async ({ page }) => {
  const { client } = await seedProject();
  await activate(page, client.path);
  await pretendLastSeen(page, 6 * 24);
  await page.goto("/client");
  await expect(page).toHaveURL("/client");
  await pretendLastSeen(page, 8 * 24);
  await page.goto("/client");
  await expect(page).toHaveURL("/sign-in");
  // Signing in again straight away works.
  await page.getByLabel("Email").fill(client.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/client");
  await page.reload();
  await expect(page).toHaveURL("/client");
});

/** Reaches something with the Tab key alone, checking that it can be seen to have focus. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let i = 0; i < 50; i++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement)) {
      const shown = await target.evaluate((el) => {
        const { outlineStyle, outlineWidth, boxShadow } = getComputedStyle(el);
        return (outlineStyle !== "none" && outlineWidth !== "0px") || boxShadow !== "none";
      });
      expect(shown, "focus can be seen").toBe(true);
      return;
    }
  }
  throw new Error("It cannot be reached with the keyboard");
}

test("a client can sign in and approve work with the keyboard alone", async ({ page }) => {
  const project = await seedProject();
  await activate(page, project.client.path);
  const ids = { project_id: project.id, organisation_id: project.client.organisationId };
  const insert = async (table: string, row: object) => {
    const { data, error } = await admin.from(table).insert(row).select("id").single();
    if (error) throw error;
    return data.id;
  };
  const deliverable_id = await insert("deliverables", { ...ids, title: "Home page" });
  const version = { ...ids, deliverable_id, number: 1, description: "Look" };
  const id = await insert("deliverable_versions", version);
  await admin
    .from("deliverable_versions")
    .update({ status: "submitted", submitted_at: new Date().toISOString() })
    .eq("id", id);
  await admin
    .from("client_memberships")
    .update({ can_approve: true })
    .eq("organisation_id", project.client.organisationId!);

  await page.context().clearCookies();
  await page.goto("/sign-in");
  await tabTo(page, page.getByLabel("Email"));
  await page.keyboard.type(project.client.email);
  await tabTo(page, page.getByLabel("Password"));
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/client");
  await tabTo(page, page.getByRole("link", { name: "Review" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Home page" })).toBeVisible();
  await tabTo(page, page.getByRole("button", { name: "Approve" }));
  await page.keyboard.press("Enter");
  await tabTo(page, page.getByRole("dialog").getByRole("button", { name: "Approve" }));
  await page.keyboard.press("Enter");
  await expect(page.getByText(/^Approved by/)).toBeVisible();
  // The button is gone, so focus moves to the content rather than being lost.
  await expect(page.locator("#main")).toBeFocused();
});

test("a long list of clients is shown a page at a time", async ({ page }) => {
  const mark = `Paged ${unique()}`;
  const rows = Array.from({ length: 51 }, (_, i) => ({
    name: `${mark} ${String(i + 1).padStart(2, "0")}`,
  }));
  const { error } = await admin.from("client_organisations").insert(rows);
  if (error) throw error;
  try {
    await becomeAdmin(page);
    await page.goto(`/admin/clients?search=${encodeURIComponent(mark)}`);
    const links = page.getByRole("main").getByRole("link", { name: mark });
    await expect(links).toHaveCount(50);
    await page.getByRole("link", { name: "Next" }).click();
    await expect(links).toHaveCount(1);
    await expect(page.getByRole("link", { name: `${mark} 51` })).toBeVisible();
    await page.getByRole("link", { name: "Previous" }).click();
    await expect(links).toHaveCount(50);
  } finally {
    await admin.from("client_organisations").delete().like("name", `${mark}%`);
  }
});

test("scenario G: with the database out of reach, everything refuses safely", async ({
  page,
  request,
}) => {
  const origin = "http://localhost:3101";
  // The same build, told to look for its database where there is none.
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", "3101"],
    {
      stdio: "ignore",
      env: {
        ...process.env,
        APP_ENV: "test",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:9",
        GITHUB_WEBHOOK_SECRET: testSecrets.webhook,
        JOB_RUNNER_SECRET: testSecrets.jobs,
      },
    },
  );
  try {
    await expect(async () => {
      expect((await request.get(`${origin}/sign-in`)).status()).toBe(200);
    }).toPass({ timeout: 30_000 });

    // The limit on guessing passwords cannot be counted, so nobody may try.
    await page.goto(`${origin}/sign-in`);
    await page.getByLabel("Email").fill("someone@example.test");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(page.locator("body")).not.toContainText(/127\.0\.0\.1|fetch|Error:/);

    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByLabel("Email")).toBeVisible();

    // GitHub and the scheduler are told it failed, so the work is not silently lost.
    const body = JSON.stringify(push(newRepository(), "x"));
    const hook = await request.post(`${origin}/api/webhooks/github`, {
      data: Buffer.from(body),
      headers: {
        "x-github-event": "push",
        "x-github-delivery": randomUUID(),
        "x-hub-signature-256": `sha256=${createHmac("sha256", testSecrets.webhook).update(body).digest("hex")}`,
      },
    });
    expect([hook.status(), await hook.json()]).toEqual([500, { result: "failed" }]);
    const jobs = await request.post(`${origin}/api/jobs/run`, {
      headers: { authorization: `Bearer ${testSecrets.jobs}` },
    });
    expect([jobs.status(), await jobs.json()]).toEqual([500, { result: "failed" }]);
  } finally {
    server.kill();
  }
});
