import AxeBuilder from "@axe-core/playwright";
import { createHmac, createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
if (new URL(url).hostname !== "127.0.0.1") throw new Error("These tests are local only");

const noSession = { auth: { persistSession: false } };
export const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, noSession);
export const browserClient = () => createClient(url, publishableKey, noSession);

export const PASSWORD = "correct horse battery staple";

export async function invite(
  kind: "client" | "staff",
  { role = "super_admin", name = "Test Person" } = {},
) {
  const id = randomUUID().slice(0, 8);
  const email = `test-${id}@example.test`;
  const organisation = `Test Company ${id}`;
  let organisationId: string | undefined;
  if (kind === "client") {
    const { data, error } = await admin
      .from("client_organisations")
      .insert({ name: organisation })
      .select("id")
      .single();
    if (error) throw error;
    organisationId = data.id;
  }
  const token = randomBytes(32).toString("base64url");
  const { error } = await admin.rpc("create_invitation", {
    p_kind: kind,
    p_email: email,
    p_full_name: name,
    p_token_hash: createHash("sha256").update(token).digest("hex"),
    p_organisation_id: organisationId,
    p_staff_role: kind === "staff" ? role : undefined,
  });
  if (error) throw error;
  return { email, organisation, organisationId, path: `/invite/${token}` };
}

export async function activate(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel("Choose a password").fill(PASSWORD);
  await page.getByRole("button", { name: "Activate account" }).click();
  await page.waitForURL(/\/(mfa|client\/profile)/);
  // New clients are first offered their business profile, which they may skip.
  const skip = page.getByRole("link", { name: "Skip for now" });
  if (page.url().includes("/client/")) await skip.click();
}

/** A member of staff, signed in with both steps. A super admin unless told otherwise. */
export async function becomeAdmin(page: Page, options?: { role?: string; name?: string }) {
  const { email, path } = await invite("staff", options);
  await activate(page, path);
  await page.getByRole("button", { name: "Set up my app" }).click();
  const secret = (await page.getByTestId("mfa-secret").textContent())!.trim();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL("/admin");
  return { email, secret };
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** What an authenticator app shows (RFC 6238). */
export function totp(secret: string) {
  const bits = [...secret.replace(/=+$/, "")]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac("sha1", key).update(counter).digest();
  const offset = mac[19]! & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Reads the newest message from the local mail catcher. */
export async function resetLink(email: string) {
  let link = "";
  await expect(async () => {
    const mail = "http://127.0.0.1:54324/api/v1";
    const found = await (await fetch(`${mail}/search?query=to:${email}`)).json();
    const message = await (await fetch(`${mail}/message/${found.messages[0].ID}`)).json();
    link = /\/reset-password\?token=[\w-]+/.exec(message.HTML)![0];
  }).toPass({ timeout: 15_000 });
  return link;
}

/** No sideways scrolling and no accessibility faults, at phone, tablet and desktop widths. */
export async function checkAccessible(page: Page, label: string) {
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${label} at ${width}`).toBe(0);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(
      violations.map((v) => `${label} ${width} ${v.id}: ${v.nodes.map((n) => n.target)}`),
    ).toEqual([]);
  }
}
