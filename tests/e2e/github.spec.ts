import { createHmac, randomInt, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  activate,
  admin,
  becomeAdmin,
  browserClient,
  checkAccessible,
  invite,
  PASSWORD,
} from "./helpers";
import { testSecrets } from "./secrets";

// Give each test its own address, so runs do not use up each other's attempt limits.
test.beforeEach(({ context }) => context.setExtraHTTPHeaders({ "x-forwarded-for": randomUUID() }));

const dialog = (page: Page) => page.getByRole("dialog");
const at = "2026-12-01T10:00:00Z";
const unique = () => randomUUID().slice(0, 8);

const newRepository = () => ({
  id: randomInt(1, 2 ** 40),
  full_name: `acme-${unique()}/shop`,
  default_branch: "main",
});
type Repository = ReturnType<typeof newRepository>;

const push = (repository: Repository, message: string, branch = "main") => ({
  repository,
  ref: `refs/heads/${branch}`,
  deleted: false,
  commits: [{ message, timestamp: at, distinct: true, author: { email: "someone@example.test" } }],
});

type Options = { event?: string; delivery?: string; signature?: string };

async function deliver(
  request: APIRequestContext,
  payload: unknown,
  { event = "push", delivery = randomUUID(), signature }: Options = {},
) {
  const data = typeof payload === "string" ? payload : JSON.stringify(payload);
  const mac = createHmac("sha256", testSecrets.webhook).update(data).digest("hex");
  const response = await request.post("/api/webhooks/github", {
    // As bytes, because Playwright rewrites text that is not valid JSON.
    data: Buffer.from(data),
    headers: {
      "content-type": "application/json",
      "x-github-event": event,
      "x-github-delivery": delivery,
      "x-hub-signature-256": signature ?? `sha256=${mac}`,
    },
  });
  return { status: response.status(), result: (await response.json()).result };
}

const runJobs = (request: APIRequestContext, secret = testSecrets.jobs) =>
  request.post("/api/jobs/run", { headers: { authorization: `Bearer ${secret}` } });

async function seedProject() {
  const client = await invite("client");
  const { data, error } = await admin
    .from("projects")
    .insert({
      organisation_id: client.organisationId,
      name: `Shop ${unique()}`,
      type: "Website development",
    })
    .select("id, name")
    .single();
  if (error) throw error;
  return { client, id: String(data.id), name: String(data.name) };
}

async function connect(project: { id: string }, repository: Repository) {
  const { error } = await admin
    .from("project_repositories")
    .insert({ project_id: project.id, full_name: repository.full_name });
  if (error) throw error;
}

const stored = async (project: { id: string }) =>
  (await admin.from("github_events").select("id, items").eq("project_id", project.id)).data ?? [];

test("only genuine GitHub requests are accepted", async ({ request }) => {
  const project = await seedProject();
  const repository = newRepository();
  await connect(project, repository);
  const payload = push(repository, "Forged");

  for (const signature of ["", "sha256=", `sha256=${"0".repeat(64)}`, `sha1=${"0".repeat(40)}`]) {
    expect(await deliver(request, payload, { signature })).toEqual({
      status: 401,
      result: "bad signature",
    });
  }
  // A genuine signature from a different message.
  const mac = createHmac("sha256", testSecrets.webhook).update("{}").digest("hex");
  expect((await deliver(request, payload, { signature: `sha256=${mac}` })).status).toBe(401);
  expect((await request.get("/api/webhooks/github")).status()).toBe(405);
  expect((await deliver(request, "x".repeat(2_000_001))).status).toBe(413);

  // Genuine, but not usable.
  expect(await deliver(request, "{}", { event: "ping" })).toEqual({ status: 200, result: "pong" });
  for (const bad of ["not json", "{}", "null", JSON.stringify({ repository })]) {
    expect(await deliver(request, bad)).toEqual({ status: 400, result: "malformed" });
  }
  expect((await deliver(request, payload, { delivery: "" })).status).toBe(400);
  expect((await deliver(request, payload, { event: "star" })).result).toBe("ignored");
  expect(await deliver(request, push(newRepository(), "Stranger"))).toEqual({
    status: 200,
    result: "unknown",
  });
  expect((await deliver(request, push(repository, "Trial", "trial"))).result).toBe("ignored");
  expect(await stored(project)).toEqual([]);

  // Jobs need their own secret.
  for (const secret of ["", "wrong", testSecrets.webhook]) {
    expect((await runJobs(request, secret)).status()).toBe(401);
  }
  expect((await request.post("/api/jobs/run")).status()).toBe(401);
});

test("the same delivery is stored once, however it is repeated", async ({ request }) => {
  const project = await seedProject();
  const repository = newRepository();
  await connect(project, repository);
  const payload = push(repository, "Once");
  const delivery = randomUUID();
  const together = await Promise.all(
    Array.from({ length: 5 }, () => deliver(request, payload, { delivery })),
  );
  expect(together.map(({ result }) => result).sort()).toEqual([
    ...Array(4).fill("duplicate"),
    "queued",
  ]);
  expect((await deliver(request, payload)).result).toBe("duplicate");
  expect(await stored(project)).toHaveLength(1);

  // Nor may another repository take over the name.
  const impostor = { ...repository, id: repository.id + 1 };
  expect((await deliver(request, push(impostor, "Mine now"))).result).toBe("unknown");
});

test("from connecting a repository to seeing its activity", async ({ page, browser, request }) => {
  const project = await seedProject();
  const repository = newRepository();
  const tab = `/admin/projects/${project.id}/github`;
  await becomeAdmin(page, { name: `Admin ${unique()}` });

  await page.goto(tab);
  await expect(page.getByText("None connected.")).toBeVisible();
  await checkAccessible(page, "GitHub tab, empty");
  await page.getByRole("button", { name: "Connect repository" }).click();
  const form = dialog(page);
  await form.getByLabel("Repository").fill("just a name");
  await form.getByRole("button", { name: "Connect repository" }).click();
  await expect(form.getByText("Enter a repository, like company/website.")).toBeVisible();
  await form.getByLabel("Repository").fill(`https://github.com/${repository.full_name}`);
  await form.getByRole("button", { name: "Connect repository" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText("Nothing received yet")).toBeVisible();

  // The same one cannot serve a second client.
  const second = await seedProject();
  await page.goto(`/admin/projects/${second.id}/github`);
  await page.getByRole("button", { name: "Connect repository" }).click();
  await form.getByLabel("Repository").fill(repository.full_name);
  await form.getByRole("button", { name: "Connect repository" }).click();
  await expect(form.getByText("already connected to a project")).toBeVisible();

  // Activity arrives, is queued, then processed and cleaned.
  const send = (event: string, payload: object) =>
    deliver(request, { repository, ...payload }, { event });
  expect(
    await deliver(request, push(repository, "Ask aina@example.test about <b>sizes</b>")),
  ).toEqual({
    status: 202,
    result: "queued",
  });
  await deliver(request, push(repository, "password: hunter2"));
  await send("pull_request", {
    action: "closed",
    pull_request: {
      number: 12,
      title: "Basket page",
      merged: true,
      created_at: at,
      updated_at: at,
      closed_at: at,
      base: { ref: "main" },
    },
  });
  await page.goto(tab);
  await expect(page.getByText("No activity yet.")).toBeVisible();
  await expect(page.getByText("Last activity received")).toBeVisible();

  await expect(async () => {
    expect((await runJobs(request)).ok()).toBe(true);
    expect((await stored(project)).map(({ items }) => items)).toEqual([null, null, null]);
  }).toPass();
  await page.reload();
  await expect(page.getByText("Ask [removed] about <b>sizes</b>")).toBeVisible();
  await expect(page.getByText("Basket page")).toBeVisible();
  await expect(page.getByText("Pull request merged #12, main")).toBeVisible();
  await expect(page.getByText("Withheld, because it may contain a secret")).toBeVisible();
  expect(await page.content()).not.toMatch(/hunter2|aina@example/);
  await checkAccessible(page, "GitHub tab");

  // Watching another branch instead.
  await page.getByRole("button", { name: `Edit ${repository.full_name}` }).click();
  await form.getByLabel("Branches to watch").fill("release, main/next");
  await form.getByRole("button", { name: "Save branches" }).click();
  await expect(page.getByText("Watching release, main/next")).toBeVisible();
  expect((await deliver(request, push(repository, "On main"))).result).toBe("ignored");
  expect((await deliver(request, push(repository, "On release", "release"))).result).toBe("queued");

  await page.goto("/admin/integrations");
  await expect(page.getByText(repository.full_name)).toBeVisible();
  await expect(page.getByText("Ready to receive signed events.")).toBeVisible();
  await checkAccessible(page, "integrations");

  // A lead sees the activity but cannot change the connection; the client sees neither.
  const leadPage = await (
    await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomUUID() } })
  ).newPage();
  const { email } = await becomeAdmin(leadPage, { role: "staff" });
  const { data: lead } = await admin.from("profiles").select("id").eq("email", email).single();
  expect((await leadPage.goto(tab))?.status()).toBe(404);
  await admin
    .from("project_members")
    .insert({ project_id: project.id, user_id: lead!.id, role: "lead" });
  await leadPage.goto(tab);
  await expect(leadPage.getByText("Basket page")).toBeVisible();
  for (const name of [/^Connect/, /^Disconnect/, /^Edit acme/]) {
    await expect(leadPage.getByRole("button", { name })).toHaveCount(0);
  }
  await leadPage.goto("/admin/integrations");
  await expect(leadPage).toHaveURL("/admin");
  await leadPage.context().clearCookies();
  await activate(leadPage, project.client.path);
  const direct = browserClient();
  await direct.auth.signInWithPassword({ email: project.client.email, password: PASSWORD });
  for (const table of ["project_repositories", "github_activity", "processing_jobs"]) {
    expect((await direct.from(table).select("*")).data, table).toEqual([]);
  }
  expect((await direct.from("github_events").select("*")).error?.code).toBe("42501");
  expect((await direct.rpc("claim_jobs", { p_limit: 1, p_lease_seconds: 1 })).error?.code).toBe(
    "42501",
  );
  await leadPage.context().close();

  // Disconnecting keeps the past and stops the future.
  await page.goto(tab);
  await page.getByRole("button", { name: `Disconnect ${repository.full_name}` }).click();
  await dialog(page).getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText("None connected.")).toBeVisible();
  await expect(page.getByText("Basket page")).toBeVisible();
  expect((await deliver(request, push(repository, "Late", "release"))).result).toBe("unknown");
  await page.goto("/admin/audit");
  await expect(
    page.getByText(`Disconnected ${repository.full_name} from ${project.name}`),
  ).toBeVisible();
});

test("work that keeps failing is shown and can be tried again", async ({ page, request }) => {
  const key = `test:${randomUUID()}`;
  const { data: job } = await admin
    .from("processing_jobs")
    .insert({ kind: `nonsense-${unique()}`, idempotency_key: key, attempts: 4 })
    .select("id, kind")
    .single();
  const status = async () =>
    (await admin.from("processing_jobs").select("status, last_error").eq("id", job!.id).single())
      .data;
  await expect(async () => {
    await runJobs(request);
    expect(await status()).toEqual({ status: "dead", last_error: "unknown kind of job" });
  }).toPass();

  await becomeAdmin(page);
  await page.goto("/admin/integrations");
  const row = page.getByRole("listitem").filter({ hasText: job!.kind });
  await expect(row).toContainText("Gave up after 5 tries");
  await checkAccessible(page, "integrations with a failure");
  await row.getByRole("button").click();
  await dialog(page).getByRole("button", { name: "Try again" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(row).toHaveCount(0);
  expect((await status())?.status).not.toBe("dead");
  await admin.from("processing_jobs").delete().eq("id", job!.id);
});
