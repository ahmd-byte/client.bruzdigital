import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  activate,
  admin,
  browserClient,
  checkAccessible,
  invite,
  PASSWORD,
  resetLink,
  signIn,
  totp,
} from "./helpers";

// Give each test its own address, so runs do not use up each other's attempt limits.
test.beforeEach(({ context }) => context.setExtraHTTPHeaders({ "x-forwarded-for": randomUUID() }));

test("client: invitation, sign-out and sign-in", async ({ page }) => {
  const { email, organisation, path } = await invite("client");

  // Opening the link, as a mail scanner would, must not use it up.
  await page.goto(path);
  await page.goto(path);
  await expect(page.getByRole("heading", { name: organisation })).toBeVisible();

  await page.getByLabel("Choose a password").fill("short");
  await page.getByRole("button", { name: "Activate account" }).click();
  await expect(page.getByText("Use at least 12 characters.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveValue("Test Person");

  await activate(page, path);
  await expect(page).toHaveURL("/client");
  await expect(page.getByText(organisation)).toBeVisible();

  const session = (await page.context().cookies()).filter((c) => c.name.startsWith("sb-"));
  expect(session.length).toBeGreaterThan(0);
  expect(session.every((cookie) => cookie.httpOnly && cookie.sameSite === "Lax")).toBe(true);

  await page.goto("/admin");
  await expect(page).toHaveURL("/client");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");
  await page.goto("/client");
  await expect(page).toHaveURL("/sign-in");

  await page.goto(path);
  await expect(page.getByRole("heading", { name: "This invitation isn’t valid" })).toBeVisible();

  await signIn(page, email, "the wrong password");
  await expect(page.getByText("don’t match")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await signIn(page, email);
  await expect(page).toHaveURL("/client");
});

test("staff: cannot enter until two-step sign-in is complete", async ({ page }) => {
  const { email, path } = await invite("staff");
  await activate(page, path);
  await expect(page).toHaveURL("/mfa");
  await page.goto("/admin");
  await expect(page).toHaveURL("/mfa");

  // The same limit applies to someone calling the database directly with only the password.
  const direct = browserClient();
  await direct.auth.signInWithPassword({ email, password: PASSWORD });
  expect((await direct.from("client_organisations").select("id")).data).toEqual([]);
  expect((await direct.from("invitations").select("id")).data).toEqual([]);

  await page.getByRole("button", { name: "Set up my app" }).click();
  await expect(page.getByAltText("QR code for your authenticator app")).toBeVisible();
  const secret = (await page.getByTestId("mfa-secret").textContent())!.trim();

  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("That code isn’t right")).toBeVisible();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/admin");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");
  await signIn(page, email);
  await expect(page).toHaveURL("/mfa");
  await expect(page.getByRole("button", { name: "Set up my app" })).toHaveCount(0);
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/admin");
  await page.goto("/client");
  await expect(page).toHaveURL("/admin");
});

test("suspending a client ends their access on the next page", async ({ page }) => {
  const { organisationId, path } = await invite("client");
  await activate(page, path);
  await expect(page).toHaveURL("/client");
  await admin
    .from("client_organisations")
    .update({ status: "suspended" })
    .eq("id", organisationId!);
  await page.goto("/client");
  await expect(page.getByRole("heading", { name: "Your access is paused" })).toBeVisible();
});

test("password reset works once, through an emailed link", async ({ page }) => {
  const { email, path } = await invite("client");
  await activate(page, path);
  await expect(page).toHaveURL("/client");

  // Being signed in does not allow a password change without the emailed link.
  await page.goto("/reset-password/new");
  await expect(page).toHaveURL("/forgot-password");
  await page.context().clearCookies();

  const answer = "If that email has an account";
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(`unknown-${randomUUID()}@example.test`);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(answer)).toBeVisible();

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(answer)).toBeVisible();

  const link = await resetLink(email);

  await page.goto(link);
  await page.goto(link);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/reset-password/new");
  await page.getByLabel("New password").fill("a different long password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL("/client");

  await page.context().clearCookies();
  await page.goto(link);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("expired or was already used")).toBeVisible();

  await signIn(page, email);
  await expect(page.getByText("don’t match")).toBeVisible();
  await signIn(page, email, "a different long password");
  await expect(page).toHaveURL("/client");
});

test("staff: a password reset still needs the second step", async ({ page }) => {
  const { email, path } = await invite("staff");
  await activate(page, path);
  await page.getByRole("button", { name: "Set up my app" }).click();
  const secret = (await page.getByTestId("mfa-secret").textContent())!.trim();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/admin");
  await page.context().clearCookies();

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.goto(await resetLink(email));
  await page.getByRole("button", { name: "Continue" }).click();

  // The emailed link alone reaches neither the password form nor the workspace.
  await expect(page).toHaveURL("/mfa?next=password");
  await page.goto("/admin");
  await expect(page).toHaveURL("/mfa");
  await page.goto("/reset-password/new");
  await expect(page).toHaveURL("/mfa?next=password");

  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/reset-password/new");
  await page.getByLabel("New password").fill("a different long password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL("/admin");
});

test("a client calling the database directly reaches only its own data", async ({ page }) => {
  const a = await invite("client");
  const b = await invite("client");
  for (const { path } of [a, b]) {
    await activate(page, path);
    await expect(page).toHaveURL("/client");
    await page.context().clearCookies();
  }

  const asA = browserClient();
  const { error } = await asA.auth.signInWithPassword({ email: a.email, password: PASSWORD });
  expect(error).toBeNull();

  const seen = await asA.from("client_organisations").select("id");
  expect(seen.data).toEqual([{ id: a.organisationId }]);
  const other = await asA.from("client_organisations").select().eq("id", b.organisationId!);
  expect(other.data).toEqual([]);
  for (const table of ["client_internal_notes", "invitations", "audit_logs", "staff_members"]) {
    const { data } = await asA.from(table).select(table === "invitations" ? "id" : "*");
    expect(data, table).toEqual([]);
  }
  const escalate = await asA
    .from("client_memberships")
    .update({ organisation_id: b.organisationId })
    .eq("organisation_id", a.organisationId!);
  expect(escalate.error?.code).toBe("42501");
  expect((await asA.rpc("find_invitation", { p_token_hash: "x" })).error).not.toBeNull();
});

test("there is no way to register without an invitation", async ({ request }) => {
  const email = `x-${randomUUID()}@example.test`;
  const { error } = await browserClient().auth.signUp({ email, password: PASSWORD });
  expect(error?.code).toBe("signup_disabled");
  for (const path of ["/sign-up", "/register", "/signup"]) {
    expect((await request.get(path)).status()).toBe(404);
  }
});

test("anonymous visitors are sent to sign in", async ({ page }) => {
  for (const path of ["/", "/admin", "/client", "/mfa", "/no-access"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/sign-in");
  }
});

test("repeated wrong passwords are refused", async ({ page }) => {
  const email = `guess-${randomUUID()}@example.test`;
  for (let i = 0; i < 11; i++) {
    await signIn(page, email, `wrong password ${i}`);
    await expect(page.getByText(i < 10 ? "don’t match" : "Too many attempts")).toBeVisible();
  }
});

test("invitation links are never passed on to other sites", async ({ request }) => {
  const { path } = await invite("client");
  const response = await request.get(path);
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("sign-in pages are accessible at every width", async ({ page }) => {
  const client = await invite("client");
  const staff = await invite("staff");
  const check = (label: string) => checkAccessible(page, label);

  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter your password.")).toBeVisible();
  await check("sign-in with errors");
  for (const path of ["/forgot-password", "/reset-password?token=x", "/invite/x", client.path]) {
    await page.goto(path);
    await check(path);
  }
  await activate(page, client.path);
  await expect(page).toHaveURL("/client");
  await check("/client");
  await page.context().clearCookies();
  await activate(page, staff.path);
  await expect(page).toHaveURL("/mfa");
  await check("/mfa");
  await page.getByRole("button", { name: "Set up my app" }).click();
  await expect(page.getByAltText("QR code for your authenticator app")).toBeVisible();
  await check("/mfa set-up");
  const secret = (await page.getByTestId("mfa-secret").textContent())!.trim();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/admin");
  await check("/admin");
});
