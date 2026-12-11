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

// Give each test its own address, so runs do not use up each other's attempt limits.
test.beforeEach(({ context }) => context.setExtraHTTPHeaders({ "x-forwarded-for": randomUUID() }));

const unique = () => randomUUID().slice(0, 8);
const dialog = (page: Page) => page.getByRole("dialog");

async function newPerson(browser: Browser) {
  const context = await browser.newContext({
    extraHTTPHeaders: { "x-forwarded-for": randomUUID() },
  });
  return context.newPage();
}

async function staffMember(browser: Browser, role = "staff") {
  const name = `Staff ${unique()}`;
  const page = await newPerson(browser);
  const { email } = await becomeAdmin(page, { role, name });
  const { data } = await admin.from("profiles").select("id").eq("email", email).single();
  return { page, name, id: String(data!.id) };
}

async function joinedClient(page: Page) {
  const client = await invite("client");
  await activate(page, client.path);
  await expect(page).toHaveURL("/client");
  return { ...client, organisationId: client.organisationId! };
}

/** A project under way, with a hidden milestone. */
async function seedProject(organisationId: string, leadId: string, memberId?: string) {
  const name = `Shop ${unique()}`;
  const project = await admin
    .from("projects")
    .insert({
      organisation_id: organisationId,
      name,
      type: "Website development",
      description: "A faster shop.",
      target_date: "2027-02-14",
    })
    .select("id")
    .single();
  if (project.error) throw project.error;
  const id = String(project.data.id);
  const people = [{ project_id: id, user_id: leadId, role: "lead" }];
  if (memberId) people.push({ project_id: id, user_id: memberId, role: "member" });
  const members = await admin.from("project_members").insert(people);
  if (members.error) throw members.error;
  const milestones = await admin.from("milestones").insert(
    (
      [
        ["Design", 40, "completed", 100, true],
        ["Building", 40, "in_progress", 50, true],
        ["Testing", 10, "not_started", 0, true],
        ["Secret clean-up", 10, "not_started", 0, false],
      ] as const
    ).map(([title, weight, status, completion, client_visible], index) => ({
      project_id: id,
      organisation_id: organisationId,
      position: index + 1,
      name: title,
      description: title === "Building" ? "Your product pages." : null,
      weight,
      status,
      completion,
      client_visible,
    })),
  );
  if (milestones.error) throw milestones.error;
  const begun = await admin.from("projects").update({ status: "in_progress" }).eq("id", id);
  if (begun.error) throw begun.error;
  return { id, name };
}

async function seedUpdates(
  project: { id: string },
  organisationId: string,
  authorId: string,
  count: number,
) {
  const { error } = await admin.from("progress_updates").insert(
    Array.from({ length: count }, (_, index) => ({
      project_id: project.id,
      organisation_id: organisationId,
      author_id: authorId,
      title: `Update ${index + 1}`,
      summary: "Some words.",
      published_at: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
    })),
  );
  if (error) throw error;
}

test("a lead's update reaches their client, and nobody else", async ({ page, browser }) => {
  const lead = await staffMember(browser);
  const member = await staffMember(browser);
  const client = await joinedClient(page);
  const other = await newPerson(browser);
  await joinedClient(other);
  const project = await seedProject(client.organisationId, lead.id, member.id);
  const updates = `/admin/projects/${project.id}/updates`;

  // Before any update.
  await page.goto("/client");
  const main = page.getByRole("main");
  await expect(main.getByText("In progress · 60%")).toBeVisible();
  await expect(main.getByText(`Led by ${lead.name}.`)).toBeVisible();
  await expect(main.locator("dd")).toHaveText(["Design", "Building", "Testing"]);
  await main.getByRole("link", { name: project.name }).click();
  await expect(page.getByRole("heading", { name: project.name })).toBeVisible();
  await expect(page.getByText("We’ll post progress here as we work.")).toBeVisible();
  await expect(page.getByText("Your product pages.")).toBeVisible();

  // A mistake keeps what was typed; a double press publishes once.
  await lead.page.goto(updates);
  await lead.page.getByRole("button", { name: "Write update" }).click();
  const form = dialog(lead.page);
  await form.getByLabel("Title").fill("Your pages are taking shape");
  await form.getByRole("button", { name: "Publish to client" }).click();
  await expect(form.getByText("Say what the client should know.")).toBeVisible();
  await expect(form.getByLabel("Title")).toHaveValue("Your pages are taking shape");
  await expect(form.getByLabel("Milestone").getByRole("option")).toHaveText([
    "None",
    "Design",
    "Building",
    "Testing",
  ]);
  await form.getByLabel("What the client should know").fill("Shoppers can now <b>filter</b>.");
  await form.getByLabel("Milestone").selectOption({ label: "Building" });
  await form.getByLabel("Done").fill("Product filters");
  await form.getByLabel("In progress").fill("The basket");
  await form.getByLabel("Coming next").fill("Payments");
  await form.getByRole("button", { name: "Publish to client" }).dblclick();
  await expect(dialog(lead.page)).toHaveCount(0);
  await expect(lead.page.getByRole("article")).toHaveCount(1);

  // The client reads it everywhere it should be.
  for (const path of ["/client", `/client/projects/${project.id}`, "/client/updates"]) {
    await page.goto(path);
    const article = page.getByRole("article");
    await expect(article).toHaveCount(1);
    await expect(article).toContainText("Your pages are taking shape");
    await expect(article).toContainText("Shoppers can now <b>filter</b>.");
    await expect(article).toContainText("Building");
    await expect(article).toContainText(`From ${lead.name}, Bruz Digital`);
    await expect(article.locator("dt")).toHaveText(["Done", "In progress", "Coming next"]);
    expect(await page.content()).not.toContain("Secret clean-up");
  }

  // Another client cannot find any of it.
  for (const path of [`/client/projects/${project.id}`, `/client/updates?project=${project.id}`]) {
    await other.goto(path);
    await expect(other.getByText("We can’t find that page")).toBeVisible();
  }
  expect((await other.goto(`/client/projects/${project.id}`))?.status()).toBe(404);
  expect((await other.goto("/client/projects/nonsense"))?.status()).toBe(404);
  await other.goto("/client/updates");
  await expect(other.getByText("No updates yet")).toBeVisible();

  // A team member can read but not write.
  await member.page.goto(updates);
  await expect(member.page.getByRole("article")).toHaveCount(1);
  for (const name of [/^Write update/, /^Edit Your pages/, /^Take back/]) {
    await expect(member.page.getByRole("button", { name })).toHaveCount(0);
  }

  // The lead corrects it, takes it back, then restores it.
  await lead.page.getByRole("button", { name: /^Edit Your pages/ }).click();
  await expect(form.getByLabel("Done")).toHaveValue("Product filters");
  await form.getByLabel("Title").fill("Pages are ready");
  await form.getByRole("button", { name: "Save correction" }).click();
  await expect(dialog(lead.page)).toHaveCount(0);
  await page.goto("/client/updates");
  await expect(page.getByRole("heading", { name: "Pages are ready" })).toBeVisible();

  await lead.page.getByRole("button", { name: "Take back Pages are ready" }).click();
  await form.getByRole("button", { name: "Take back" }).click();
  await expect(lead.page.getByText("Taken back, hidden from the client.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No updates yet")).toBeVisible();
  await lead.page.getByRole("button", { name: "Restore Pages are ready" }).click();
  await form.getByRole("button", { name: "Restore" }).click();
  await expect(lead.page.getByText("Taken back")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Pages are ready" })).toBeVisible();

  // Archiving the project removes the lot.
  await admin
    .from("projects")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", project.id);
  await page.reload();
  await expect(page.getByText("No updates yet")).toBeVisible();
  expect((await page.goto(`/client/projects/${project.id}`))?.status()).toBe(404);
  await lead.page.reload();
  await expect(lead.page.getByRole("button", { name: "Write update" })).toHaveCount(0);
  for (const each of [lead.page, member.page, other]) await each.context().close();
});

test("the workspace works on a phone and is accessible at every width", async ({
  page,
  browser,
}) => {
  const lead = await staffMember(browser, "super_admin");
  const client = await joinedClient(page);
  for (const path of ["/client/projects", "/client/updates", "/client/team"]) {
    await page.goto(path);
    await checkAccessible(page, `${path} while empty`);
  }
  const project = await seedProject(client.organisationId, lead.id);
  await seedUpdates(project, client.organisationId, lead.id, 22);
  for (const path of [
    "/client",
    "/client/projects",
    `/client/projects/${project.id}`,
    "/client/updates",
    "/client/team",
  ]) {
    await page.goto(path);
    await checkAccessible(page, path);
  }

  // Getting around by thumb.
  await page.setViewportSize({ width: 360, height: 740 });
  const bar = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  await bar.getByRole("link", { name: "Overview" }).click();
  await expect(page).toHaveURL("/client");
  await bar.getByRole("link", { name: "Projects" }).click();
  await page.getByRole("main").getByRole("link", { name: project.name }).click();
  await expect(bar.getByRole("link", { name: "Projects" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "All updates for this project" }).click();
  await expect(page.getByRole("article")).toHaveCount(20);
  await expect(page.getByRole("article").first()).toContainText("Update 22");
  await page.getByRole("link", { name: "Older updates" }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(page.getByText(`For ${project.name}.`)).toBeVisible();
  await bar.getByRole("button", { name: "More" }).click();
  await dialog(page).getByRole("link", { name: "My Bruz team" }).click();
  await expect(page.getByRole("heading", { name: "My Bruz team" })).toBeVisible();
  await expect(page.getByText(lead.name)).toBeVisible();
  await expect(page.getByText("Project lead")).toBeVisible();

  // Links that make no sense are ignored.
  await page.goto("/client/updates?project=x&before=yesterday");
  await expect(page.getByRole("article")).toHaveCount(20);

  // The staff side.
  await lead.page.goto(`/admin/projects/${project.id}/updates`);
  await checkAccessible(lead.page, "updates");
  await lead.page.getByRole("button", { name: "Write update" }).click();
  await dialog(lead.page).getByRole("button", { name: "Publish to client" }).click();
  await expect(dialog(lead.page).getByText("Give the update a title.")).toBeVisible();
  await checkAccessible(lead.page, "update form");

  // Finished work leaves the overview.
  await admin.from("projects").update({ status: "completed" }).eq("id", project.id);
  await page.goto("/client");
  await expect(page.getByText("No work in progress")).toBeVisible();
  await page.getByRole("link", { name: "See your projects" }).click();
  await expect(page.getByText("Completed · 60%")).toBeVisible();
  await lead.page.context().close();
});

test("a client calling the database directly cannot touch updates", async ({ page, browser }) => {
  const lead = await staffMember(browser);
  await lead.page.context().close();
  const client = await joinedClient(page);
  const theirs = await seedProject(client.organisationId, lead.id);
  await seedUpdates(theirs, client.organisationId, lead.id, 1);
  const stranger = await invite("client");
  const foreign = await seedProject(stranger.organisationId!, lead.id);
  await seedUpdates(foreign, stranger.organisationId!, lead.id, 1);

  const direct = browserClient();
  await direct.auth.signInWithPassword({ email: client.email, password: PASSWORD });
  const read = await direct.from("progress_updates").select("project_id");
  expect(read.data).toEqual([{ project_id: theirs.id }]);
  const added = await direct.from("progress_updates").insert({
    project_id: theirs.id,
    organisation_id: client.organisationId,
    title: "Fake",
    summary: "Fake",
  });
  expect(added.error?.code).toBe("42501");
  const changed = await direct
    .from("progress_updates")
    .update({ title: "Fake" })
    .eq("project_id", theirs.id)
    .select("id");
  expect(changed.data).toEqual([]);
  expect(
    (await direct.from("progress_updates").delete().eq("project_id", theirs.id)).error?.code,
  ).toBe("42501");
  const team = await direct.rpc("project_team", { p_project: theirs.id });
  expect(team.data).toEqual([
    { user_id: null, full_name: lead.name, job_title: null, role: "lead" },
  ]);
  expect((await direct.rpc("project_team", { p_project: foreign.id })).data).toEqual([]);
});
