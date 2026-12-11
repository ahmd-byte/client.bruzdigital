import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  activate,
  admin,
  becomeAdmin,
  browserClient,
  checkAccessible,
  invite,
  PASSWORD,
} from "./helpers";
import { seedProject, unique } from "./portal";

test.beforeEach(({ context }) => context.setExtraHTTPHeaders({ "x-forwarded-for": randomUUID() }));

const dialog = (page: Page) => page.getByRole("dialog");
const newPage = async (browser: Browser) =>
  (await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomUUID() } })).newPage();

type Person = { email: string };
const idOf = async ({ email }: Person) =>
  String((await admin.from("profiles").select("id").eq("email", email).single()).data!.id);

async function join(page: Page, project: { id: string }, role: "lead" | "member") {
  const person = await becomeAdmin(page, { role: "staff", name: `Person ${unique()}` });
  const { error } = await admin
    .from("project_members")
    .insert({ project_id: project.id, user_id: await idOf(person), role });
  if (error) throw error;
}

async function becomeApprover(page: Page, client: Person & { path: string }, approver = true) {
  await activate(page, client.path);
  const { error } = await admin
    .from("client_memberships")
    .update({ can_approve: approver })
    .eq("user_id", await idOf(client));
  if (error) throw error;
}

/** A 1×1 picture. */
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

async function attach(page: Page, name: string, buffer: Buffer) {
  await page.getByRole("button", { name: "Add file" }).click();
  await dialog(page).getByLabel("File").setInputFiles({ name, mimeType: "image/png", buffer });
  await dialog(page).getByRole("button", { name: "Add file" }).click();
}

async function prepare(page: Page, title: string) {
  await page.getByRole("button", { name: "Prepare work" }).click();
  await dialog(page).getByLabel("Name").fill(title);
  await dialog(page).getByLabel("What the client is looking at").fill("The first page people see.");
  await dialog(page).getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
}

async function send(page: Page) {
  await page.getByRole("button", { name: "Send to client" }).click();
  await dialog(page).getByRole("button", { name: "Send to client" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText("With the client").first()).toBeVisible();
}

test("scenario D: from sending work to approving a second version", async ({ page, browser }) => {
  const project = await seedProject();
  const client = await newPage(browser);
  await becomeApprover(client, project.client);
  await client.goto("/client/approvals");
  await expect(client.getByText("Nothing to approve yet")).toBeVisible();
  await checkAccessible(client, "approvals, empty");

  await join(page, project, "lead");
  await page.goto(`/admin/projects/${project.id}/approvals`);
  await expect(page.getByText("Nothing to approve yet")).toBeVisible();
  await page.getByRole("button", { name: "Prepare work" }).click();
  await dialog(page).getByLabel("Preview link").fill("javascript:alert(1)");
  await dialog(page).getByRole("button", { name: "Save and continue" }).click();
  await expect(dialog(page).getByText("Give it a name.")).toBeVisible();
  await expect(dialog(page).getByText("Say what the client is looking at.")).toBeVisible();
  await expect(dialog(page).getByText("Enter a secure web address")).toBeVisible();
  await checkAccessible(page, "preparing work, with errors");
  const title = `Homepage ${unique()}`;
  await dialog(page).getByLabel("Name").fill(title);
  await dialog(page)
    .getByLabel("What the client is looking at")
    .fill("The first page. <b>Not bold</b>");
  await dialog(page).getByLabel("What to check").fill("The colours");
  await dialog(page).getByLabel("Preview link").fill("preview.example.com/home");
  await dialog(page).getByLabel("Answer needed by").fill("2030-01-31");
  await dialog(page).getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("<b>Not bold</b>")).toBeVisible();
  const preview = page.getByRole("link", { name: "Open the preview" });
  await expect(preview).toHaveAttribute("href", "https://preview.example.com/home");
  await expect(preview).toHaveAttribute("rel", "noopener noreferrer");

  // Only real pictures and PDFs may be attached.
  await attach(page, "page.png", Buffer.from("<!doctype html><script>alert(1)</script>"));
  await expect(dialog(page).getByText("Choose a PNG, JPEG, WebP or PDF file.")).toBeVisible();
  await dialog(page)
    .getByLabel("File")
    .setInputFiles({ name: "big.png", mimeType: "image/png", buffer: Buffer.alloc(4_300_000) });
  await dialog(page).getByRole("button", { name: "Add file" }).click();
  await expect(dialog(page).getByText("smaller than 4 MB")).toBeVisible();
  await page.keyboard.press("Escape");
  await attach(page, "wrong.png", png);
  await expect(page.getByRole("link", { name: "wrong.png" })).toBeVisible();
  await page.getByRole("button", { name: "Remove wrong.png" }).click();
  await dialog(page).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("link", { name: "wrong.png" })).toHaveCount(0);
  await attach(page, "Home page.jpeg", png);
  const file = page.getByRole("link", { name: "Home page.png" });
  await expect(file).toBeVisible();
  await checkAccessible(page, "work before sending");

  // The client cannot reach any of it yet.
  const admins = page.url();
  const id = admins.split("/").at(-1)!;
  const fileUrl = (await file.getAttribute("href"))!;
  expect((await client.goto(`/client/approvals/${id}`))?.status()).toBe(404);
  expect((await client.request.get(fileUrl)).status()).toBe(404);

  await send(page);
  for (const name of ["Edit", "Discard", "Add file", "Send to client"]) {
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
  }

  // The client is told, looks, and asks for changes.
  await client.goto("/client");
  await expect(client.getByText(`${title} needs your approval`)).toBeVisible();
  await checkAccessible(client, "overview with something to approve");
  await client.getByRole("link", { name: "Review" }).click();
  await expect(client.getByText("The colours")).toBeVisible();
  await expect(client.getByText("Answer needed by 31 Jan 2030")).toBeVisible();
  await checkAccessible(client, "approval, waiting");
  const download = client.waitForEvent("download");
  await client.getByRole("link", { name: "Home page.png" }).click();
  expect((await download).suggestedFilename()).toBe("Home page.png");
  const opened = await client.request.get(fileUrl);
  expect(opened.status()).toBe(200);
  expect(opened.headers()["content-disposition"]).toContain("attachment");
  expect(opened.headers()["content-type"]).toBe("image/png");
  expect((await opened.body()).equals(png)).toBe(true);

  await client.getByRole("button", { name: "Ask for changes" }).click();
  await dialog(client).getByRole("button", { name: "Send to Bruz Digital" }).click();
  await expect(dialog(client).getByText("Tell us what you’d like changed.")).toBeVisible();
  await checkAccessible(client, "asking for changes");
  await dialog(client).getByLabel("What would you like changed?").fill("A larger logo, please");
  await dialog(client).getByRole("button", { name: "Send to Bruz Digital" }).click();
  await expect(client.getByText("We’re working on it.")).toBeVisible();
  await expect(client.getByRole("button", { name: "Approve" })).toHaveCount(0);

  // The lead is told, and sends a second version.
  await page.goto("/admin");
  await expect(page.getByText("The client asked for changes")).toBeVisible();
  await checkAccessible(page, "staff overview with something to do");
  await page.getByRole("link", { name: title }).click();
  await expect(page).toHaveURL(admins);
  await expect(page.getByText("A larger logo, please")).toBeVisible();
  await page.getByRole("button", { name: "New version" }).click();
  await dialog(page).getByLabel("What the client is looking at").fill("With a larger logo.");
  await dialog(page).getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByText("Not sent yet")).toBeVisible();
  await client.reload();
  await expect(client.getByText("With a larger logo.")).toHaveCount(0);
  await send(page);
  await checkAccessible(page, "second version sent");

  // Two tabs: only the first answer counts.
  await client.reload();
  await expect(client.getByText("With a larger logo.")).toBeVisible();
  const other = await client.context().newPage();
  await other.goto(client.url());
  await client.getByRole("button", { name: "Approve" }).click();
  await expect(dialog(client)).toContainText("not agreeing to a payment");
  await dialog(client).getByLabel("Anything to add?").fill("Lovely");
  await dialog(client).getByRole("button", { name: "Approve" }).dblclick();
  await expect(client.getByText(/^Approved by/)).toBeVisible();
  await other.getByRole("button", { name: "Ask for changes" }).click();
  await dialog(other).getByLabel("What would you like changed?").fill("Wait");
  await dialog(other).getByRole("button", { name: "Send to Bruz Digital" }).click();
  await expect(dialog(other).getByText("already been answered")).toBeVisible();

  // Both answers stay.
  await client.reload();
  const history = client.getByRole("region", { name: "Earlier versions" });
  await expect(history.getByText("A larger logo, please")).toBeVisible();
  await expect(client.getByText("Lovely")).toBeVisible();
  await expect(client.getByText("Wait", { exact: true })).toHaveCount(0);
  await checkAccessible(client, "approval, answered");
  await client.goto("/client");
  await expect(client.getByText("needs your approval")).toHaveCount(0);
  await client.goto(`/client/projects/${project.id}`);
  await expect(client.getByRole("link", { name: title })).toBeVisible();
  await page.goto("/admin/approvals");
  await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
  await checkAccessible(page, "all approvals");
  await client.context().close();
});

test("nobody else can see or answer it", async ({ page, browser }) => {
  const project = await seedProject();
  const client = await newPage(browser);
  await becomeApprover(client, project.client, false);

  // A member prepares it, but cannot send it.
  await join(page, project, "member");
  await page.goto(`/admin/projects/${project.id}/approvals`);
  const title = `Design ${unique()}`;
  await prepare(page, title);
  await attach(page, "a.png", png);
  const fileUrl = (await page.getByRole("link", { name: "a.png" }).getAttribute("href"))!;
  await expect(page.getByRole("button", { name: "Send to client" })).toHaveCount(0);
  await expect(page.getByText("until a project lead sends it")).toBeVisible();
  const address = page.url();

  // A lead cannot send it while nobody could answer.
  const lead = await newPage(browser);
  await join(lead, project, "lead");
  await lead.goto(address);
  await lead.getByRole("button", { name: "Send to client" }).click();
  await dialog(lead).getByRole("button", { name: "Send to client" }).click();
  await expect(dialog(lead).getByText("Nobody at this client can approve work")).toBeVisible();
  const person = await idOf(project.client);
  const allow = (can_approve: boolean) =>
    admin.from("client_memberships").update({ can_approve }).eq("user_id", person);
  await allow(true);
  await lead.reload();
  await send(lead);
  // Staff are never offered the answer.
  await expect(lead.getByRole("button", { name: "Approve" })).toHaveCount(0);

  // A colleague at the client who may not approve.
  await allow(false);
  const path = `/client/approvals/${address.split("/").at(-1)}`;
  await client.goto(path);
  await expect(client.getByText("A colleague who approves work")).toBeVisible();
  await expect(client.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await client.goto("/client");
  await expect(client.getByText("needs your approval")).toHaveCount(0);
  const { data: version } = await admin
    .from("deliverable_versions")
    .select("id")
    .eq("project_id", project.id)
    .single();
  const decide = { p_version: version!.id, p_decision: "approved", p_feedback: null };
  const own = browserClient();
  await own.auth.signInWithPassword({ email: project.client.email, password: PASSWORD });
  expect((await own.rpc("decide_version", decide)).error?.code).toBe("42501");

  // Another client, who may approve their own work.
  const rival = await invite("client");
  const stranger = await newPage(browser);
  await becomeApprover(stranger, rival);
  expect((await stranger.goto(path))?.status()).toBe(404);
  expect((await stranger.request.get(fileUrl)).status()).toBe(404);
  const direct = browserClient();
  await direct.auth.signInWithPassword({ email: rival.email, password: PASSWORD });
  for (const table of [
    "deliverables",
    "deliverable_versions",
    "attachments",
    "approval_decisions",
  ]) {
    // Some columns are private, so only ask for one that is not.
    const { data } = await direct.from(table).select("project_id");
    expect(data, table).toEqual([]);
  }
  expect((await direct.rpc("decide_version", decide)).error?.code).toBe("42501");
  const { data: stored } = await admin
    .from("attachments")
    .select("path")
    .eq("version_id", version!.id)
    .single();
  const bucket = direct.storage.from("deliverables");
  const filePath = String(stored!.path);
  expect((await bucket.download(filePath)).error).not.toBeNull();
  expect((await bucket.createSignedUrl(filePath, 60)).data).toBeNull();
  expect((await bucket.list(filePath.split("/")[0])).data).toEqual([]);
  expect(bucket.getPublicUrl(filePath).data.publicUrl).toContain("/public/");
  expect((await fetch(bucket.getPublicUrl(filePath).data.publicUrl)).ok).toBe(false);
  expect(
    (await bucket.upload(`${version!.id}/x`, png, { contentType: "image/png" })).error,
  ).not.toBeNull();
  await bucket.remove([filePath]);
  expect((await lead.request.get(fileUrl)).status()).toBe(200);

  // Someone signed out.
  const nobody = await newPage(browser);
  await nobody.goto(fileUrl);
  await expect(nobody).toHaveURL("/sign-in");
  // Unassigned staff.
  await becomeAdmin(nobody, { role: "staff" });
  expect((await nobody.goto(address))?.status()).toBe(404);
  expect((await nobody.request.get(fileUrl)).status()).toBe(404);
  await nobody.goto("/admin/approvals");
  await expect(nobody.getByText(title)).toHaveCount(0);

  // Discarding a second version leaves the first alone.
  await page.reload();
  await page.getByRole("button", { name: "New version" }).click();
  await dialog(page).getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByText("Not sent yet")).toBeVisible();
  await attach(page, "b.png", png);
  await expect(page.getByRole("link", { name: "b.png" })).toBeVisible();
  await page.getByRole("button", { name: "Discard" }).click();
  await dialog(page).getByRole("button", { name: "Discard" }).click();
  await expect(page.getByText("With the client")).toBeVisible();
  await expect(page.getByRole("link", { name: "a.png" })).toBeVisible();
  for (const each of [client, lead, stranger, nobody]) await each.context().close();
});

test("unsent work can be discarded", async ({ page }) => {
  const project = await seedProject();
  await join(page, project, "lead");
  await page.goto(`/admin/projects/${project.id}/approvals`);
  await prepare(page, "A mistake");
  await page.getByRole("button", { name: "Discard" }).click();
  await dialog(page).getByRole("button", { name: "Discard" }).click();
  await expect(page).toHaveURL(`/admin/projects/${project.id}/approvals`);
  await expect(page.getByText("Nothing to approve yet")).toBeVisible();
});

test("a draft is edited, kept, and published once however often it is pressed", async ({
  page,
}) => {
  const project = await seedProject();
  await join(page, project, "lead");
  const { data: run } = await admin
    .from("ai_generation_runs")
    .insert({
      project_id: project.id,
      evidence: { evidence: [{ id: "E1", kind: "commit", text: "Work" }] },
    })
    .select("id")
    .single();
  const title = `Robot words ${unique()}`;
  const { error } = await admin.rpc("save_draft", {
    p_run: run!.id,
    p_model: "Pretend AI",
    p_output: {
      title,
      summary: "From the robot",
      completedWork: [],
      workInProgress: [],
      nextSteps: [],
      blockers: [],
      evidenceIds: ["E1"],
      uncertainties: [],
    },
    p_concerns: [],
  });
  expect(error).toBeNull();

  await page.goto("/admin/drafts");
  await checkAccessible(page, "AI drafts");
  await page.getByRole("link", { name: title }).click();
  await page.getByLabel("What the client should know").fill("From a person");
  // Enter saves; it never publishes.
  await page.getByLabel("Title").fill("Better words");
  await page.getByLabel("Title").press("Enter");
  await expect(page.getByText("Edits saved.")).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Better words");
  const published = async () =>
    (await admin.from("progress_updates").select("title").eq("project_id", project.id)).data;
  expect(await published()).toEqual([]);
  await page.reload();
  await expect(page.getByLabel("What the client should know")).toHaveValue("From a person");
  await expect(page.getByText("Edited by")).toBeVisible();
  await page.getByText("What the AI wrote").click();
  await expect(page.getByText("From the robot")).toBeVisible();
  await checkAccessible(page, "a draft with history");

  // Two tabs at the same moment, each pressed twice.
  const other = await page.context().newPage();
  await other.goto(page.url());
  await Promise.all(
    [page, other].map((each) =>
      each.getByRole("button", { name: "Publish to client" }).dblclick({ noWaitAfter: true }),
    ),
  );
  await expect(async () => expect(await published()).toEqual([{ title: "Better words" }])).toPass();
  await page.waitForTimeout(1000);
  expect(await published()).toHaveLength(1);
  const { data: draft } = await admin
    .from("ai_update_drafts")
    .select("status, output, ai_draft_revisions(title)")
    .eq("run_id", run!.id)
    .single();
  expect(draft).toMatchObject({ status: "published", output: { title } });
  expect(draft!.ai_draft_revisions).toHaveLength(2);
});
