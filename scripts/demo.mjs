// Sets up two made-up people and a made-up project in the LOCAL database, for trying the portal.
// Their sign-in details go to .env.demo, which is never committed, and are shown at /dev.
// Safe to run again: it repairs the sign-ins and keeps the project.
// Usage: npm run demo
import { createHash, createHmac, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  console.error("This script only works with the local database.");
  process.exit(1);
}
const options = { auth: { persistSession: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, options);

async function must(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}
const add = async (table, row) =>
  (await must(admin.from(table).insert(row).select("id").single())).id;

/** An account with a new password, made through a real invitation if it does not exist yet. */
async function person(email, name, invitation) {
  const password = randomBytes(9).toString("base64url");
  const found = await must(admin.from("profiles").select("id").eq("email", email).maybeSingle());
  if (found) {
    await must(admin.auth.admin.updateUserById(found.id, { password }));
    return { id: found.id, email, password };
  }
  const hash = createHash("sha256").update(randomBytes(32)).digest("hex");
  await must(
    admin.rpc("create_invitation", {
      p_email: email,
      p_full_name: name,
      p_token_hash: hash,
      ...invitation,
    }),
  );
  const invited = await must(admin.rpc("find_invitation", { p_token_hash: hash }));
  const id =
    invited.orphanUserId ??
    (await must(admin.auth.admin.createUser({ email, password, email_confirm: true }))).user.id;
  if (invited.orphanUserId) await must(admin.auth.admin.updateUserById(id, { password }));
  await must(
    admin.rpc("accept_invitation", { p_token_hash: hash, p_user_id: id, p_full_name: name }),
  );
  return { id, email, password };
}

/** What an authenticator app shows (RFC 6238). */
function totp(secret) {
  const bits = [...secret.replace(/=+$/, "")]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac("sha1", key).update(counter).digest();
  const offset = mac[19] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Gives the account a fresh authenticator, and returns its secret. */
async function authenticator({ id, email, password }) {
  const { factors } = await must(admin.auth.admin.mfa.listFactors({ userId: id }));
  for (const factor of factors) {
    await must(admin.auth.admin.mfa.deleteFactor({ userId: id, id: factor.id }));
  }
  const own = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, options);
  await must(own.auth.signInWithPassword({ email, password }));
  const { id: factorId, totp: made } = await must(
    own.auth.mfa.enroll({ factorType: "totp", issuer: "Bruz Digital" }),
  );
  await must(own.auth.mfa.challengeAndVerify({ factorId, code: totp(made.secret) }));
  return made.secret;
}

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function project(organisation_id, lead) {
  const project_id = await add("projects", {
    organisation_id,
    name: "Demo: online bakery shop",
    type: "Website development",
    description: "A made-up project for trying the portal.",
    start_date: day(-30),
    target_date: day(45),
  });
  const ids = { project_id, organisation_id };
  await must(admin.from("project_members").insert({ project_id, user_id: lead, role: "lead" }));
  const plan = [
    ["Requirements", 10, 100, "completed", -20],
    ["Design", 25, 100, "completed", -5],
    ["Build the shop", 40, 50, "in_progress", 15],
    ["Testing", 15, 0, "not_started", 30],
    ["Launch", 10, 0, "not_started", 45],
  ];
  const milestones = [];
  for (const [i, [name, weight, completion, status, target]] of plan.entries()) {
    milestones.push(
      await add("milestones", {
        ...ids,
        position: i + 1,
        name,
        weight,
        completion,
        status,
        target_date: day(target),
        client_visible: true,
      }),
    );
  }
  await must(admin.from("projects").update({ status: "in_progress" }).eq("id", project_id));
  for (const title of ["Connect the payment page", "Add product photos"]) {
    await add("tasks", { project_id, milestone_id: milestones[2], title, assignee_id: lead });
  }
  const updates = [
    ["Design approved", "The design is settled, so we have started building.", 1],
    ["Product pages are ready", "Shoppers can now browse every cake and see its price.", 2],
  ];
  for (const [title, summary, milestone] of updates) {
    await add("progress_updates", {
      ...ids,
      author_id: lead,
      milestone_id: milestones[milestone],
      title,
      summary,
      planned: "The basket and checkout come next.",
    });
  }
  const deliverable_id = await add("deliverables", {
    ...ids,
    milestone_id: milestones[2],
    title: "Homepage design",
  });
  const version = await add("deliverable_versions", {
    ...ids,
    deliverable_id,
    number: 1,
    description: "The first page shoppers see. Tell us if it feels like your bakery.",
    instructions: "The colours, and whether the opening hours are right.",
    due_date: day(7),
  });
  await must(
    admin
      .from("deliverable_versions")
      .update({ status: "submitted", submitted_at: new Date().toISOString(), submitted_by: lead })
      .eq("id", version),
  );
}

const staff = await person("demo-admin@example.test", "Demo Admin", {
  p_kind: "staff",
  p_staff_role: "super_admin",
  p_job_title: "Project lead",
});
await must(
  admin
    .from("staff_members")
    .update({ status: "active", role: "super_admin" })
    .eq("user_id", staff.id),
);

const name = "Demo: Seri Bakery";
const known = await must(
  admin.from("client_organisations").select("id").eq("name", name).maybeSingle(),
);
const organisation = known?.id ?? (await add("client_organisations", { name, industry: "Food" }));
const client = await person("demo-client@example.test", "Demo Client", {
  p_kind: "client",
  p_organisation_id: organisation,
  p_can_approve: true,
});
const existing = await must(
  admin.from("projects").select("id").eq("organisation_id", organisation).limit(1),
);
if (existing.length === 0) await project(organisation, staff.id);

writeFileSync(
  ".env.demo",
  [
    "# Made-up people in the local database. Made by: npm run demo",
    `DEMO_CLIENT_EMAIL=${client.email}`,
    `DEMO_CLIENT_PASSWORD=${client.password}`,
    `DEMO_ADMIN_EMAIL=${staff.email}`,
    `DEMO_ADMIN_PASSWORD=${staff.password}`,
    `DEMO_ADMIN_SECRET=${await authenticator(staff)}`,
    "",
  ].join("\n"),
);
console.log(`Ready. Open ${process.env.NEXT_PUBLIC_APP_URL}/dev`);
