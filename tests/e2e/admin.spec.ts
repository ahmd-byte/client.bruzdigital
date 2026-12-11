import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import {
  activate,
  admin,
  becomeAdmin,
  browserClient,
  checkAccessible,
  invite,
  PASSWORD,
  totp,
} from "./helpers";

// Give each test its own address, so runs do not use up each other's attempt limits.
test.beforeEach(({ context }) => context.setExtraHTTPHeaders({ "x-forwarded-for": randomUUID() }));

const unique = () => randomUUID().slice(0, 8);

/** The portal's own address differs from the test server's, so only the path is used. */
async function shownLink(page: Page) {
  return new URL(await page.getByRole("textbox", { name: "Invitation link" }).inputValue())
    .pathname;
}

async function addClient(page: Page) {
  const id = unique();
  const name = `Kedai <b>${id}</b> & Co`;
  const email = `owner-${id}@example.test`;
  await page.goto("/admin/clients/new");
  await page.getByLabel("Business name").fill(name);
  await page.getByLabel("Main contact’s name").fill(`Owner ${id}`);
  await page.getByLabel("Main contact’s email").fill(email);
  await page.getByLabel("Internal notes").fill("Pays late");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page.getByRole("heading", { name: `${name} has been added` })).toBeVisible();
  return { id, name, email, person: `Owner ${id}`, link: await shownLink(page) };
}

test("scenario A: from adding a client to the client's own profile", async ({ page, browser }) => {
  await becomeAdmin(page);

  // A mistake keeps what was typed and creates nothing.
  await page.goto("/admin/clients/new");
  await page.getByLabel("Business name").fill("Half typed");
  await page.getByLabel("Main contact’s email").fill("not an email");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page.getByText("Enter a full email address")).toBeVisible();
  await expect(page.getByLabel("Business name")).toHaveValue("Half typed");

  const client = await addClient(page);

  // The same link reached the local test inbox, with the name made safe.
  const mail = "http://127.0.0.1:54324/api/v1";
  const found = await (await fetch(`${mail}/search?query=to:${client.email}`)).json();
  const message = await (await fetch(`${mail}/message/${found.messages[0].ID}`)).json();
  expect(message.HTML).toContain(client.link);
  expect(message.HTML).not.toContain("<b>");

  await page.getByRole("link", { name: "Open client" }).click();
  await expect(page.getByText("Nobody has joined yet.")).toBeVisible();
  await expect(page.getByLabel("Notes", { exact: true })).toHaveValue("Pays late");

  // The client joins in a browser of their own.
  const theirs = await (await browser.newContext()).newPage();
  await theirs.goto(client.link);
  await theirs.getByLabel("Choose a password").fill(PASSWORD);
  await theirs.getByRole("button", { name: "Activate account" }).click();
  await expect(theirs).toHaveURL("/client/profile?welcome=1");
  await expect(theirs.getByLabel("Business name")).toHaveValue(client.name);
  await theirs.getByLabel("Website").fill("javascript:alert(1)");
  await theirs.getByRole("button", { name: "Save" }).click();
  await expect(theirs.getByText("Enter a web address")).toBeVisible();
  await theirs.getByLabel("Website").fill("kedai.example.com");
  await theirs.getByLabel("What the business does").fill("Sells kuih");
  await theirs.getByRole("button", { name: "Save" }).click();
  await expect(theirs).toHaveURL("/client");
  expect(await theirs.content()).not.toContain("Pays late");

  await page.reload();
  await expect(page.getByText("Active, added")).toBeVisible();
  await expect(page.getByText("Can approve work")).toBeVisible();
  await expect(page.getByLabel("Website")).toHaveValue("https://kedai.example.com/");

  // An admin's edit saves and stays on screen.
  await page.getByLabel("Industry").fill("Food");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await expect(page.getByLabel("Industry")).toHaveValue("Food");

  // Suspending takes effect on the client's next page, and can be undone.
  const confirm = page.getByRole("dialog").getByRole("button", { name: "Suspend" });
  await page.getByRole("button", { name: "Suspend", exact: true }).click();
  await confirm.click();
  await expect(page.getByText("Suspended, added")).toBeVisible();
  await expect(page.getByRole("button", { name: "Invite person" })).toHaveCount(0);
  await theirs.goto("/client");
  await expect(theirs.getByText("Your access is paused")).toBeVisible();
  await page.getByRole("button", { name: "Restore access", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore access" }).click();
  await expect(page.getByText("Active, added")).toBeVisible();
  await theirs.goto("/client");
  await expect(theirs.getByRole("heading", { name: `Welcome, ${client.person}` })).toBeVisible();

  // Everything above was recorded.
  await page.goto("/admin/audit");
  for (const line of [
    `Added client ${client.name}`,
    `Invited ${client.email} as a client`,
    `${client.person} joined the portal`,
    `Suspended ${client.name}`,
    `Activated ${client.name}`,
  ]) {
    await expect(page.getByText(line, { exact: true }).first()).toBeVisible();
  }
  await theirs.context().close();
});

test("invitations can be renewed and cancelled", async ({ page, request }) => {
  await becomeAdmin(page);
  const client = await addClient(page);
  await page.getByRole("link", { name: "Open client" }).click();

  await page.getByRole("button", { name: `New link for ${client.person}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "New link" }).click();
  await expect(page.getByRole("dialog", { name: "New invitation link" })).toBeVisible();
  const renewed = await shownLink(page);
  expect(renewed).not.toBe(client.link);
  expect(await (await request.get(client.link)).text()).toContain("isn’t valid");
  expect(await (await request.get(renewed)).text()).toContain("Activate account");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: `Cancel invitation for ${client.person}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel invitation" }).click();
  await expect(page.getByText("Waiting to join")).toHaveCount(0);
  expect(await (await request.get(renewed)).text()).toContain("isn’t valid");

  // Archiving hides the client from the list, but a filter still finds it.
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("Archived, added")).toBeVisible();
  await page.goto("/admin/clients");
  await page.getByLabel("Business name").fill(client.id);
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page.getByText("No clients match")).toBeVisible();
  await page.getByLabel("Status").selectOption("archived");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page.getByRole("link", { name: client.name }).first()).toBeVisible();
});

test("a second person at a client can be invited, limited and suspended", async ({ page }) => {
  await becomeAdmin(page);
  const client = await addClient(page);
  await page.getByRole("link", { name: "Open client" }).click();
  await page.getByRole("button", { name: "Invite person" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Second Person");
  await dialog.getByLabel("Email").fill(`second-${client.id}@example.test`);
  await dialog.getByRole("button", { name: "Invite" }).click();
  const link = await shownLink(page);
  await page.keyboard.press("Escape");

  const theirs = await (await page.context().browser()!.newContext()).newPage();
  await activate(theirs, link);
  await page.reload();
  await expect(page.getByText("Can view only")).toBeVisible();

  await page.getByRole("button", { name: "Allow approvals by Second Person" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow approvals" }).click();
  await expect(page.getByText("Can approve work")).toBeVisible();
  await page.getByRole("button", { name: "Suspend Second Person" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Suspend" }).click();
  await expect(
    page.getByRole("button", { name: "Restore access for Second Person" }),
  ).toBeVisible();
  await theirs.goto("/client");
  await expect(theirs.getByText("Your access is paused")).toBeVisible();
  await theirs.context().close();
});

test("team: ordinary staff reach none of the admin tools until promoted", async ({
  page,
  browser,
}) => {
  await becomeAdmin(page);
  const id = unique();
  const name = `Staff ${id}`;
  await page.goto("/admin/team");
  await page.getByRole("button", { name: "Invite team member" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Email").fill("wrong");
  await dialog.getByLabel("Role").selectOption("super_admin");
  await dialog.getByRole("button", { name: "Invite" }).click();
  await expect(dialog.getByText("Enter a full email address")).toBeVisible();
  await expect(dialog.getByLabel("Role")).toHaveValue("super_admin");
  await dialog.getByLabel("Role").selectOption("staff");
  await dialog.getByLabel("Email").fill(`staff-${id}@example.test`);
  await dialog.getByRole("button", { name: "Invite" }).click();
  const link = await shownLink(page);

  const theirs = await (await browser.newContext()).newPage();
  await activate(theirs, link);
  await theirs.getByRole("button", { name: "Set up my app" }).click();
  const secret = (await theirs.getByTestId("mfa-secret").textContent())!.trim();
  await theirs.getByLabel("6-digit code").fill(totp(secret));
  await theirs.getByRole("button", { name: "Continue" }).click();
  await expect(theirs).toHaveURL("/admin");
  await expect(theirs.getByRole("link", { name: "Clients" })).toHaveCount(0);
  for (const path of [
    "/admin/clients",
    "/admin/clients/new",
    `/admin/clients/${randomUUID()}`,
    "/admin/team",
    "/admin/audit",
  ]) {
    await theirs.goto(path);
    await expect(theirs, path).toHaveURL("/admin");
  }

  await page.goto("/admin/team");
  await page.getByRole("button", { name: `Edit ${name}` }).click();
  await page.getByRole("dialog").getByLabel("Role").selectOption("super_admin");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog").getByText("Saved.")).toBeVisible();
  await theirs.goto("/admin/team");
  await expect(theirs).toHaveURL("/admin/team");

  // Nobody is offered a way to change their own access.
  await expect(theirs.getByText(`${name} (you)`)).toBeVisible();
  await expect(theirs.getByRole("button", { name: `Suspend ${name}` })).toHaveCount(0);

  await page.goto("/admin/team");
  await page.getByRole("button", { name: `Suspend ${name}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Suspend" }).click();
  await expect(page.getByRole("button", { name: `Restore access for ${name}` })).toBeVisible();
  await theirs.goto("/admin");
  await expect(theirs.getByText("Your access is paused")).toBeVisible();
  await theirs.context().close();
});

test("clients cannot reach the admin tools, by page or by database", async ({ page }) => {
  const { email, path, organisationId } = await invite("client");
  await activate(page, path);
  await expect(page).toHaveURL("/client");
  for (const target of ["/admin/clients", "/admin/team", "/admin/audit"]) {
    await page.goto(target);
    await expect(page, target).toHaveURL("/client");
  }

  const direct = browserClient();
  await direct.auth.signInWithPassword({ email, password: PASSWORD });
  const create = await direct.rpc("create_client", {
    p_name: "X",
    p_contact_name: "X",
    p_email: `x-${unique()}@example.test`,
    p_token_hash: "0".repeat(64),
  });
  expect(create.error?.code).toBe("42501");
  const activateSelf = await direct
    .from("client_organisations")
    .update({ status: "archived" })
    .eq("id", organisationId!)
    .select("id");
  expect(activateSelf.data).toEqual([]);
  const { data } = await admin
    .from("client_organisations")
    .select("status")
    .eq("id", organisationId!)
    .single();
  expect(data?.status).toBe("active");
});

test("admin and profile screens are accessible at every width", async ({ page }) => {
  // Dozens of full page checks, which a busy computer does slowly.
  test.setTimeout(240_000);
  await becomeAdmin(page);
  await page.goto("/admin/clients/new");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page.getByText("Enter the business name.")).toBeVisible();
  await checkAccessible(page, "new client with errors");
  await addClient(page);
  await checkAccessible(page, "client added");
  await page.getByRole("link", { name: "Open client" }).click();
  await expect(page.getByText("Nobody has joined yet.")).toBeVisible();
  await checkAccessible(page, "client");
  await page.getByRole("button", { name: "Invite person" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await checkAccessible(page, "invite dialog");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await checkAccessible(page, "confirm dialog");
  for (const path of ["/admin", "/admin/clients", "/admin/team", "/admin/audit"]) {
    await page.goto(path);
    await checkAccessible(page, path);
  }
  await page.context().clearCookies();
  const { path } = await invite("client");
  await activate(page, path);
  await page.goto("/client/profile?welcome=1");
  await checkAccessible(page, "/client/profile");
});
