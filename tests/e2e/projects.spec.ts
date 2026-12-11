import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  activate,
  becomeAdmin,
  browserClient,
  checkAccessible,
  invite,
  PASSWORD,
  signIn,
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

async function staffMember(browser: Browser) {
  const name = `Staff ${unique()}`;
  const page = await newPerson(browser);
  await becomeAdmin(page, { role: "staff", name });
  return { page, name };
}

/** A client who has already joined. */
async function joinedClient(page: Page) {
  const client = await invite("client");
  await activate(page, client.path);
  await expect(page).toHaveURL("/client");
  return client;
}

async function createProject(
  page: Page,
  options: { client: string; lead: string; template?: string },
) {
  const name = `Project ${unique()}`;
  await page.goto("/admin/projects/new");
  await page.getByLabel("Client", { exact: true }).selectOption({ label: options.client });
  await page.getByLabel("Project name").fill(name);
  await page.getByLabel("Type").selectOption("Website development");
  if (options.template)
    await page.getByLabel("Milestones").selectOption({ label: options.template });
  await page.getByLabel("Project lead").selectOption({ label: options.lead });
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  return { name, path: new URL(page.url()).pathname };
}

async function changeStatus(page: Page, label: string) {
  await page.getByRole("button", { name: "Change status" }).click();
  await dialog(page).getByLabel("New status").selectOption({ label });
  await dialog(page).getByRole("button", { name: "Change status" }).click();
}

test("scenario B: from creating a project to the client seeing it", async ({ page, browser }) => {
  const theirs = await newPerson(browser);
  const client = await joinedClient(theirs);
  const otherClient = await newPerson(browser);
  await joinedClient(otherClient);
  const lead = await staffMember(browser);
  const member = await staffMember(browser);
  const outsider = await staffMember(browser);

  // A super admin creates the project. A mistake keeps what was chosen.
  await becomeAdmin(page);
  await page.goto("/admin/projects/new");
  await page.getByLabel("Client", { exact: true }).selectOption({ label: client.organisation });
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("Enter the project name.")).toBeVisible();
  await expect(page.getByLabel("Client", { exact: true })).toHaveValue(client.organisationId!);
  const project = await createProject(page, { client: client.organisation, lead: lead.name });

  // With no milestones there is no percentage, and work cannot start.
  await expect(page.getByText("No milestones yet")).toBeVisible();
  await changeStatus(page, "In progress");
  await expect(dialog(page).getByText("must total 100%")).toBeVisible();

  // The lead adds a team member and sets the plan.
  await lead.page.goto(project.path);
  await lead.page.getByRole("button", { name: "Add person" }).click();
  await dialog(lead.page).getByLabel("Person").selectOption({ label: member.name });
  await dialog(lead.page).getByRole("button", { name: "Add to project" }).click();
  await expect(lead.page.getByRole("button", { name: `Remove ${member.name}` })).toBeVisible();
  await expect(lead.page.getByRole("button", { name: `Make ${member.name} lead` })).toHaveCount(0);

  await lead.page.getByRole("link", { name: "Edit milestones" }).click();
  const plan: [string, string][] = [
    ["Requirements", "10"],
    ["Design", "20"],
    ["Development", "40"],
    ["Testing", "20"],
    ["Delivery", "30"],
  ];
  for (const [index, [name, weight]] of plan.entries()) {
    await lead.page.getByRole("button", { name: "Add milestone" }).click();
    await lead.page.getByLabel(`Milestone ${index + 1}`, { exact: true }).fill(name);
    await lead.page.getByLabel(`Weight, % for ${name}`).fill(weight);
  }
  await lead.page.getByRole("checkbox").nth(4).uncheck();
  await lead.page.getByRole("button", { name: "Save milestones" }).click();
  await expect(lead.page.getByText("cannot total more than 100%. They total 120%")).toBeVisible();
  await lead.page.getByLabel("Weight, % for Delivery").fill("10");
  await lead.page.getByRole("button", { name: "Save milestones" }).click();
  await expect(lead.page).toHaveURL(project.path);
  await expect(lead.page.getByText("Hidden from the client.")).toBeVisible();
  await changeStatus(lead.page, "In progress");
  await expect(dialog(lead.page)).toHaveCount(0);

  // The worked example from the brief: 50%.
  for (const [name, status, percent] of [
    ["Requirements", "completed", undefined],
    ["Design", "completed", undefined],
    ["Development", "in_progress", "50"],
  ] as const) {
    await lead.page.getByRole("button", { name: `Update ${name}` }).click();
    await dialog(lead.page).getByLabel("Status").selectOption(status);
    if (percent) {
      await dialog(lead.page).getByLabel("How much is done").fill(percent);
      await dialog(lead.page).getByLabel(member.name).check();
    }
    await dialog(lead.page).getByRole("button", { name: "Save progress" }).click();
    await expect(dialog(lead.page)).toHaveCount(0);
  }
  await expect(lead.page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");

  // Tasks: the lead gives one out; the member can finish it but not touch the lead's.
  await lead.page.goto(`${project.path}/tasks`);
  for (const [title, who] of [
    ["Build the basket", member.name],
    ["Review the basket", lead.name],
  ] as const) {
    await lead.page.getByRole("button", { name: "Add task to Development" }).click();
    await dialog(lead.page).getByLabel("Task", { exact: true }).fill(title);
    await dialog(lead.page).getByLabel("Given to").selectOption({ label: who });
    await dialog(lead.page).getByLabel("Notes").fill("Secret task note");
    await dialog(lead.page).getByRole("button", { name: "Save task" }).click();
    await expect(dialog(lead.page)).toHaveCount(0);
  }
  await member.page.goto("/admin");
  await member.page.getByRole("link", { name: /Build the basket/ }).click();
  await expect(member.page.getByRole("button", { name: "Edit Review the basket" })).toHaveCount(0);
  await expect(member.page.getByRole("button", { name: "Change status" })).toHaveCount(0);
  await member.page.getByRole("button", { name: "Edit Build the basket" }).click();
  await dialog(member.page).getByLabel("Status").selectOption("completed");
  await dialog(member.page).getByRole("button", { name: "Save task" }).click();
  await expect(dialog(member.page)).toHaveCount(0);
  await member.page.goto("/admin");
  await expect(member.page.getByText("You have no unfinished tasks.")).toBeVisible();
  await member.page.goto(`${project.path}/plan`);
  await expect(member.page).toHaveURL(project.path);

  // Staff off the project cannot find it.
  await outsider.page.goto("/admin/projects");
  await expect(outsider.page.getByText("No projects yet")).toBeVisible();
  for (const path of ["", "/tasks", "/plan", "/edit"]) {
    expect((await outsider.page.goto(project.path + path))?.status()).toBe(404);
  }
  await outsider.page.goto("/admin/projects/new");
  await expect(outsider.page).toHaveURL("/admin");

  // The client sees the right project, without anything internal.
  await theirs.goto("/client");
  await expect(theirs.getByRole("heading", { name: project.name })).toBeVisible();
  await expect(theirs.getByText("In progress · 50%")).toBeVisible();
  const seen = await theirs.content();
  for (const internal of ["Delivery", "Secret task note", "Build the basket"]) {
    expect(seen).not.toContain(internal);
  }
  await otherClient.goto("/client");
  await expect(otherClient.getByText("No projects yet")).toBeVisible();

  // Archiving hides it.
  await page.goto(project.path);
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Archive" }).click();
  await expect(page.getByRole("button", { name: "Restore" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change status" })).toHaveCount(0);
  await theirs.goto("/client");
  await expect(theirs.getByText("No projects yet")).toBeVisible();

  await page.goto("/admin/audit");
  await expect(page.getByText(`Archived project ${project.name}`)).toBeVisible();
  await expect(
    page.getByText(`Changed Development in ${project.name}: progress 0% to 50%`),
  ).toBeVisible();
  for (const other of [theirs, otherClient, lead.page, member.page, outsider.page]) {
    await other.context().close();
  }
});

test("two people editing the same plan cannot overwrite each other", async ({ page }) => {
  const name = `Admin ${unique()}`;
  await becomeAdmin(page, { name });
  const client = await invite("client");
  const project = await createProject(page, {
    client: client.organisation,
    lead: name,
    template: "Website",
  });
  await page.goto(`${project.path}/plan`);
  const second = await page.context().newPage();
  await second.goto(`${project.path}/plan`);
  await second.getByLabel("Milestone 1", { exact: true }).fill("Discovery");
  await second.getByRole("button", { name: "Move Discovery down" }).click();
  await second.getByRole("button", { name: "Save milestones" }).click();
  await expect(second).toHaveURL(project.path);
  await expect(second.getByRole("listitem").filter({ hasText: "Weight" }).nth(1)).toContainText(
    "Discovery",
  );

  await page.getByLabel("Milestone 1", { exact: true }).fill("Mine");
  await page.getByRole("button", { name: "Save milestones" }).click();
  await expect(page.getByText("Someone else changed these milestones")).toBeVisible();
  await expect(page.getByLabel("Milestone 1", { exact: true })).toHaveValue("Mine");
});

test("templates can be added, changed and deleted", async ({ page }) => {
  await becomeAdmin(page);
  const name = `Template ${unique()}`;
  await page.goto("/admin/templates/new");
  await page.getByLabel("Template name").fill(name);
  await page.getByRole("button", { name: "Add milestone" }).click();
  await page.getByLabel("Milestone 1", { exact: true }).fill("Only step");
  await page.getByLabel("Weight, % for Only step").fill("90");
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByText("Weights must total 100%. They total 90%")).toBeVisible();
  await page.getByLabel("Weight, % for Only step").fill("100");
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page).toHaveURL("/admin/templates");
  await page.getByRole("link", { name: `Edit ${name}` }).click();
  await page.getByLabel("Milestone 1", { exact: true }).fill("First step");
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByText("First step")).toBeVisible();
  await page.getByRole("button", { name: `Delete ${name}` }).click();
  await dialog(page).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText(name)).toHaveCount(0);

  const type = `Type ${unique()}`;
  await page.getByRole("button", { name: "Add type" }).click();
  await dialog(page).getByLabel("Type", { exact: true }).fill(type);
  await dialog(page).getByRole("button", { name: "Add type" }).click();
  await page.getByRole("button", { name: `Remove ${type}` }).click();
  await dialog(page).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText(type)).toHaveCount(0);
});

test("a client calling the database directly cannot read or change project internals", async ({
  page,
  browser,
}) => {
  const theirs = await newPerson(browser);
  const client = await joinedClient(theirs);
  await theirs.context().close();
  const name = `Admin ${unique()}`;
  await becomeAdmin(page, { name });
  const project = await createProject(page, { client: client.organisation, lead: name });
  const id = project.path.split("/").at(-1)!;

  const direct = browserClient();
  await direct.auth.signInWithPassword({ email: client.email, password: PASSWORD });
  expect((await direct.from("projects").select("id")).data).toEqual([{ id }]);
  for (const table of ["tasks", "project_members", "milestone_members", "project_templates"]) {
    expect((await direct.from(table).select("*")).data, table).toEqual([]);
  }
  const renamed = await direct.from("projects").update({ name: "x" }).eq("id", id).select("id");
  expect(renamed.data).toEqual([]);
  for (const [fn, args] of [
    ["save_milestones", { p_project: id, p_version: "", p_milestones: [] }],
    ["set_project_archived", { p_project: id, p_archived: true }],
    ["set_project_member", { p_project: id, p_user: randomUUID(), p_role: "member" }],
  ] as const) {
    expect((await direct.rpc(fn, args)).error?.code, fn).toBe("42501");
  }
});

test("project screens are accessible at every width", async ({ page }) => {
  const client = await invite("client");
  const name = `Admin ${unique()}`;
  await becomeAdmin(page, { name });
  await page.goto("/admin/projects/new");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("Enter the project name.")).toBeVisible();
  await checkAccessible(page, "new project with errors");
  const project = await createProject(page, {
    client: client.organisation,
    lead: name,
    template: "Website",
  });
  await checkAccessible(page, "project");
  await page
    .getByRole("button", { name: /^Update / })
    .first()
    .click();
  await expect(dialog(page)).toBeVisible();
  await checkAccessible(page, "progress dialog");
  for (const path of [
    `${project.path}/plan`,
    `${project.path}/tasks`,
    `${project.path}/edit`,
    "/admin/projects",
    "/admin/templates",
    "/admin/templates/new",
    `/admin/clients/${client.organisationId}`,
  ]) {
    await page.goto(path);
    await checkAccessible(page, path);
  }
  await page.goto(`${project.path}/tasks`);
  await page
    .getByRole("button", { name: /^Add task/ })
    .first()
    .click();
  await expect(dialog(page)).toBeVisible();
  await checkAccessible(page, "task dialog");

  await page.context().clearCookies();
  await activate(page, client.path);
  await expect(page.getByRole("heading", { name: project.name })).toBeVisible();
  await checkAccessible(page, "client with a project");
  await page.context().clearCookies();
  await signIn(page, client.email);
  await expect(page).toHaveURL("/client");
});
