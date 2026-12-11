import { randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";
import { activate, admin, becomeAdmin, browserClient, checkAccessible, PASSWORD } from "./helpers";
import { runJobs, seedProject, unique } from "./portal";

test.beforeEach(({ context }) => context.setExtraHTTPHeaders({ "x-forwarded-for": randomUUID() }));

type Project = Awaited<ReturnType<typeof seedProject>>;

const newPage = async (browser: Browser) =>
  (await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomUUID() } })).newPage();

const idOf = async (email: string) =>
  String((await admin.from("profiles").select("id").eq("email", email).single()).data!.id);

async function must(query: PromiseLike<{ error: unknown }>) {
  const { error } = await query;
  if (error) throw error;
}

/** A lead on a project, and a client who may approve its work. */
async function people(page: Page, browser: Browser) {
  const project = await seedProject();
  const { email } = await becomeAdmin(page, { role: "staff", name: "Aina Lead" });
  const leadId = await idOf(email);
  const client = await newPage(browser);
  await activate(client, project.client.path);
  await must(
    admin
      .from("client_memberships")
      .update({ can_approve: true })
      .eq("user_id", await idOf(project.client.email)),
  );
  await must(
    admin.from("project_members").insert({ project_id: project.id, user_id: leadId, role: "lead" }),
  );
  return { project, lead: { email, id: leadId }, client };
}

/** Work that is waiting for the client's answer. */
async function sendWork(project: Project, title: string) {
  const ids = { project_id: project.id, organisation_id: project.client.organisationId };
  const { data, error } = await admin
    .from("deliverables")
    .insert({ ...ids, title })
    .select("id")
    .single();
  if (error) throw error;
  const version = await admin
    .from("deliverable_versions")
    .insert({ ...ids, deliverable_id: data.id, number: 1, description: "Look" })
    .select("id")
    .single();
  await must(
    admin
      .from("deliverable_versions")
      .update({ status: "submitted", submitted_at: new Date().toISOString() })
      .eq("id", version.data!.id),
  );
  return String(data.id);
}

const mail = "http://127.0.0.1:54324/api/v1";
/** The subjects of what someone was sent, newest first. */
async function inbox(email: string): Promise<{ ID: string; Subject: string }[]> {
  return (await (await fetch(`${mail}/search?query=to:${email}`)).json()).messages;
}
const subjects = async (email: string) => (await inbox(email)).map(({ Subject }) => Subject);
const read = async (id: string): Promise<{ Text: string; HTML: string }> =>
  (await fetch(`${mail}/message/${id}`)).json();

const APPROVED = "A client approved your work";
const CHANGES = "A client asked for changes";

/** Several runners at once, as happens if one is slow. Others' jobs may be ahead in the queue. */
async function sendMail(request: APIRequestContext) {
  await Promise.all([1, 2, 3].map(() => runJobs(request)));
}

const menuItem = (page: Page) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Notifications/ });
const entry = (page: Page, text: string): Locator => page.getByRole("button", { name: text });

test("a client is told in the portal, and the lead by email as well", async ({
  page,
  browser,
  request,
}) => {
  const { project, lead, client } = await people(page, browser);
  await client.goto("/client/notifications");
  await expect(client.getByText("Nothing yet")).toBeVisible();
  await checkAccessible(client, "notifications, empty");

  const title = `Homepage ${unique()}`;
  await sendWork(project, title);
  await must(
    admin.from("progress_updates").insert({
      project_id: project.id,
      organisation_id: project.client.organisationId,
      author_id: lead.id,
      title: "We started",
      summary: "Words",
    }),
  );
  await client.goto("/client");
  await expect(menuItem(client)).toHaveAccessibleName(/Notifications\s*, 2 unread/);
  await checkAccessible(client, "overview with a badge");
  await menuItem(client).click();
  await expect(entry(client, "New update: We started")).toBeVisible();
  await checkAccessible(client, "notifications");

  // Opening one goes there, and marks it read.
  await entry(client, `${title} is ready for you to look at`).click();
  await expect(client.getByRole("heading", { name: title })).toBeVisible();
  await expect(menuItem(client)).toHaveAccessibleName(/, 1 unread/);
  await menuItem(client).click();
  await client.getByRole("button", { name: "Mark all as read" }).click();
  await expect(client.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
  await expect(menuItem(client)).toHaveAccessibleName("Notifications");
  await expect(entry(client, "We started")).toBeVisible();

  // Scenario D: the client answers, and the lead is emailed.
  await entry(client, title).click();
  await client.getByRole("button", { name: "Ask for changes" }).click();
  await client.getByLabel("What would you like changed?").fill("Something private");
  await client.getByRole("button", { name: "Send to Bruz Digital" }).click();
  await expect(client.getByText("We’re working on it.")).toBeVisible();
  await expect(async () => {
    await sendMail(request);
    expect(await subjects(lead.email)).toContain(CHANGES);
  }).toPass({ timeout: 30_000 });
  await sendMail(request);
  const sent = (await inbox(lead.email)).filter(({ Subject }) => Subject === CHANGES);
  expect(sent).toHaveLength(1);
  const { Text, HTML } = await read(sent[0]!.ID);
  expect(Text).toContain(project.name);
  expect(Text).toContain(`/admin/projects/${project.id}/approvals/`);
  // The rest is read after signing in.
  for (const words of [title, "Something private"]) expect(Text + HTML).not.toContain(words);

  await page.goto("/admin");
  await expect(menuItem(page)).toHaveAccessibleName(/unread/);
  await menuItem(page).click();
  await checkAccessible(page, "staff notifications");
  await entry(page, `The client asked for changes to ${title}`).click();
  await expect(page.getByText("Something private")).toBeVisible();

  // A client gets no email, whatever happens. Only the test's own invitation could be there.
  expect(await subjects(project.client.email)).toEqual([]);

  // The client can use only their own, even by talking to the database directly.
  const own = browserClient();
  await own.auth.signInWithPassword({ email: project.client.email, password: PASSWORD });
  const { data } = await own.from("notifications").select("user_id");
  expect(new Set(data!.map(({ user_id }) => user_id))).toEqual(
    new Set([await idOf(project.client.email)]),
  );
  await client.context().close();
});

test("staff choose which emails they get", async ({ page, browser, request }) => {
  const { project, lead, client } = await people(page, browser);
  await page.goto("/admin/notifications");
  await page.getByRole("link", { name: "Email settings" }).click();
  await expect(page.getByLabel("Problems with the portal")).toHaveCount(0);
  await checkAccessible(page, "email settings");
  await page.getByLabel("Answers from clients").uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await expect(page.getByLabel("Answers from clients")).not.toBeChecked();
  await page.reload();
  await expect(page.getByLabel("Answers from clients")).not.toBeChecked();
  await expect(page.getByLabel("New tasks and projects")).toBeChecked();

  const title = `Design ${unique()}`;
  const id = await sendWork(project, title);
  await client.goto(`/client/approvals/${id}`);
  await client.getByRole("button", { name: "Approve" }).click();
  await client.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await expect(client.getByText(/^Approved by/)).toBeVisible();
  // The email about joining the project shows that sending works at all.
  await expect(async () => {
    await sendMail(request);
    expect(await subjects(lead.email)).toContain("You’re on a project");
  }).toPass({ timeout: 30_000 });
  expect(await subjects(lead.email)).not.toContain(APPROVED);
  await page.goto("/admin/notifications");
  await expect(entry(page, `The client approved ${title}`)).toBeVisible();
  await client.context().close();
});

test("an email that fails is tried again, and delivered once", async ({
  page,
  browser,
  request,
}) => {
  const { project, lead, client } = await people(page, browser);
  // The test inbox refuses this, as a real service would.
  const bad = `not-an-address-${unique()}`;
  await must(admin.from("profiles").update({ email: bad }).eq("id", lead.id));
  const { data: task } = await admin
    .from("milestones")
    .insert({
      project_id: project.id,
      organisation_id: project.client.organisationId,
      position: 1,
      name: "Build",
      weight: 100,
    })
    .select("id")
    .single();
  await must(
    admin.from("tasks").insert({
      project_id: project.id,
      milestone_id: task!.id,
      title: "A task",
      assignee_id: lead.id,
    }),
  );
  const { data: notice } = await admin
    .from("notifications")
    .select("email_deliveries(id, status)")
    .eq("user_id", lead.id)
    .eq("kind", "task_assigned")
    .single();
  const delivery = [notice!.email_deliveries].flat()[0]!;
  const job = async () =>
    (
      await admin
        .from("processing_jobs")
        .select("id, status, attempts, last_error")
        .eq("idempotency_key", `email.send:${delivery.id}`)
        .single()
    ).data!;
  await expect(async () => {
    await runJobs(request);
    expect(await job()).toMatchObject({
      status: "queued",
      attempts: 1,
      last_error: "the email service refused: 400",
    });
  }).toPass({ timeout: 30_000 });

  await must(admin.from("profiles").update({ email: lead.email }).eq("id", lead.id));
  const now = () =>
    must(
      admin
        .from("processing_jobs")
        .update({ run_after: new Date(Date.now() - 60_000).toISOString() })
        .eq("idempotency_key", `email.send:${delivery.id}`),
    );
  await now();
  await expect(async () => {
    await sendMail(request);
    expect((await job()).status).toBe("done");
  }).toPass({ timeout: 30_000 });
  const state = await admin
    .from("email_deliveries")
    .select("status")
    .eq("id", delivery.id)
    .single();
  expect(state.data!.status).toBe("sent");

  // Even if the same job is somehow run again.
  await must(
    admin
      .from("processing_jobs")
      .update({ status: "queued" })
      .eq("id", (await job()).id),
  );
  await now();
  await expect(async () => {
    await sendMail(request);
    expect((await job()).status).toBe("done");
  }).toPass({ timeout: 30_000 });
  expect((await subjects(lead.email)).filter((s) => s === "You have a new task")).toHaveLength(1);
  await client.context().close();
});

test("an overdue milestone is reported once", async ({ page, browser, request }) => {
  const { project, lead, client } = await people(page, browser);
  await must(
    admin.from("milestones").insert({
      project_id: project.id,
      organisation_id: project.client.organisationId,
      position: 1,
      name: "Late work",
      weight: 100,
      target_date: "2026-01-10",
    }),
  );
  await must(admin.from("projects").update({ status: "in_progress" }).eq("id", project.id));
  await expect(async () => {
    await sendMail(request);
    expect(await subjects(lead.email)).toContain("A milestone is overdue");
  }).toPass({ timeout: 30_000 });
  await sendMail(request);
  expect((await subjects(lead.email)).filter((s) => s === "A milestone is overdue")).toHaveLength(
    1,
  );
  await page.goto("/admin/notifications");
  await expect(entry(page, "Late work was planned for 10 Jan 2026")).toBeVisible();
  // The client is told of the new status, but not that we are late.
  await client.goto("/client/notifications");
  await expect(entry(client, `${project.name} changed to: In progress`)).toBeVisible();
  await expect(client.getByText("Late work")).toHaveCount(0);
  await client.context().close();
});
