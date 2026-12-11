import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { activate, admin, becomeAdmin, browserClient, PASSWORD, totp } from "./helpers";
import { newRepository, seedProject, unique } from "./portal";

// Scenarios E and F. Rather than name each table, function and page, these tests find them, so
// anything added later is attacked too.

type Row = Record<string, unknown>;

async function must<R extends { data: unknown; error: unknown }>(
  query: PromiseLike<R>,
): Promise<R["data"]> {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
const add = async (table: string, row: Row) =>
  (await must(admin.from(table).insert(row).select().single())) as Row & { id: string };

const newPage = async (browser: Browser) =>
  (await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomUUID() } })).newPage();

/** One client's business, with something in every table, all of it carrying the same mark. */
async function victim(browser: Browser) {
  const mark = `SECRET${unique()}`;
  const project = await seedProject();
  made.push(project.id);
  const page = await newPage(browser);
  await activate(page, project.client.path);
  await page.context().close();
  const org = project.client.organisationId!;
  const user = (await must(
    admin.from("profiles").select("id").eq("email", project.client.email).single(),
  )) as { id: string };
  await must(admin.from("client_organisations").update({ name: mark }).eq("id", org));
  await must(admin.from("projects").update({ name: mark }).eq("id", project.id));
  await must(admin.from("profiles").update({ full_name: mark }).eq("id", user.id));
  await must(admin.from("client_memberships").update({ can_approve: true }).eq("user_id", user.id));
  const ids = { project_id: project.id, organisation_id: org };
  await must(admin.from("client_internal_notes").upsert({ organisation_id: org, notes: mark }));
  const milestone = await add("milestones", { ...ids, position: 1, name: mark, weight: 100 });
  const task = await add("tasks", {
    project_id: project.id,
    milestone_id: milestone.id,
    title: mark,
  });
  const update = await add("progress_updates", {
    ...ids,
    author_id: user.id,
    title: mark,
    summary: mark,
  });
  const deliverable = await add("deliverables", { ...ids, title: mark });
  const version = await add("deliverable_versions", {
    ...ids,
    deliverable_id: deliverable.id,
    number: 1,
    description: mark,
  });
  const file = await add("attachments", {
    ...ids,
    version_id: version.id,
    name: `${mark}.png`,
    type: "image/png",
    size: 1,
  });
  await must(
    admin
      .from("deliverable_versions")
      .update({ status: "submitted", submitted_at: new Date().toISOString() })
      .eq("id", version.id),
  );
  const run = await add("ai_generation_runs", {
    project_id: project.id,
    note: mark,
    evidence: { evidence: [{ id: "E1", kind: "commit", text: mark }] },
  });
  const draft = await add("ai_update_drafts", {
    run_id: run.id,
    project_id: project.id,
    model: "m",
    output: { title: mark },
  });
  await must(admin.from("project_ai_settings").insert({ project_id: project.id, enabled: true }));
  const repository = await add("project_repositories", {
    project_id: project.id,
    full_name: newRepository().full_name,
  });
  const invitation = await add("invitations", {
    kind: "client",
    email: `${mark.toLowerCase()}@example.test`,
    full_name: mark,
    organisation_id: org,
    token_hash: randomUUID().replaceAll("-", "").repeat(2),
    expires_at: "2099-01-01",
  });
  const pool = {
    project: project.id,
    organisation: org,
    user: user.id,
    milestone: milestone.id,
    task: task.id,
    update: update.id,
    deliverable: deliverable.id,
    version: version.id,
    file: file.id,
    run: run.id,
    draft: draft.id,
    repository: repository.id,
    invitation: invitation.id,
  };
  return { mark, pool };
}
type Victim = Awaited<ReturnType<typeof victim>>;

type Property = { format?: string; type?: string };
type Api = {
  definitions: Record<string, { properties: Record<string, Property> }>;
  paths: Record<
    string,
    {
      post?: {
        parameters: { in: string; schema?: { properties?: Record<string, Property> } }[];
      };
    }
  >;
};

/** Everything the database offers over the network, as it describes itself. */
async function api() {
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/`, {
    headers: { apikey: process.env.SUPABASE_SECRET_KEY! },
  });
  const { definitions, paths } = (await response.json()) as Api;
  const functions = Object.entries(paths)
    .filter(([path]) => path.startsWith("/rpc/"))
    .map(([path, { post }]) => ({
      name: path.slice(5),
      params: post?.parameters.find((p) => p.in === "body")?.schema?.properties ?? {},
    }));
  return { tables: Object.entries(definitions), functions };
}

const scope = (columns: Record<string, Property>, name: string) =>
  name === "projects"
    ? (["id", "project"] as const)
    : name === "client_organisations"
      ? (["id", "organisation"] as const)
      : name === "profiles"
        ? (["id", "user"] as const)
        : "project_id" in columns
          ? (["project_id", "project"] as const)
          : "organisation_id" in columns
            ? (["organisation_id", "organisation"] as const)
            : null;

/** Everything the victim has, to prove that nothing changed. */
async function snapshot({ pool }: Victim, tables: Awaited<ReturnType<typeof api>>["tables"]) {
  const all: Record<string, string[]> = {};
  for (const [name, { properties }] of tables) {
    const where = scope(properties, name);
    // Refused attempts are allowed to leave a trace in the log.
    if (!where || name === "audit_logs") continue;
    const rows = await must(admin.from(name).select().eq(where[0], pool[where[1]]));
    all[name] = (rows as Row[]).map((row) => JSON.stringify(row)).sort();
  }
  return all;
}

const value = (name: string, { format, type }: Property): unknown => {
  if (name === "p_decision") return "approved";
  if (name === "p_role") return "member";
  if (name === "p_kind") return "staff";
  if (format === "date") return "2030-01-01";
  if (format?.startsWith("timestamp")) return "2030-01-01T00:00:00Z";
  if (format === "jsonb") return [];
  if (type === "array") return [];
  if (type === "integer" || type === "number") return 1;
  if (type === "boolean") return true;
  return "x";
};

/** Reads, changes and calls everything there is, always aiming at the victim. */
async function attack(db: SupabaseClient, target: Victim, who: string) {
  const { mark, pool } = target;
  const { tables, functions } = await api();
  expect(tables.length, "tables found").toBeGreaterThan(25);
  expect(functions.length, "functions found").toBeGreaterThan(25);
  const before = await snapshot(target, tables);
  const leaks: string[] = [];
  const look = (what: string, data: unknown) => {
    if (JSON.stringify(data ?? null).includes(mark)) leaks.push(`${who}: ${what}`);
  };

  for (const [name, { properties }] of tables) {
    const all = await db.from(name).select();
    look(name, all.data);
    // Some columns are private, which refuses the whole row. Ask for each alone.
    if (all.error) {
      for (const column of Object.keys(properties)) {
        look(`${name}.${column}`, (await db.from(name).select(column)).data);
      }
    }
    const where = scope(properties, name);
    if (!where) continue;
    const [column, key] = where;
    for (const [field, property] of Object.entries(properties)) {
      const { data } = await db
        .from(name)
        .update({ [field]: property.format === "uuid" ? randomUUID() : value(field, property) })
        .eq(column, pool[key])
        .select(column);
      if (data?.length) leaks.push(`${who}: changed ${name}.${field}`);
    }
    const gone = await db.from(name).delete().eq(column, pool[key]).select(column);
    if (gone.data?.length) leaks.push(`${who}: deleted from ${name}`);
    const made = await db.from(name).insert({ [column]: pool[key], title: mark, name: mark });
    if (!made.error) leaks.push(`${who}: added to ${name}`);
  }

  // Work left for the server to do on the victim's behalf.
  for (const [kind, payload] of Object.entries({
    "ai.draft": { run: pool.run },
    "github.process": { event: pool.run },
  })) {
    const job = { kind, payload, idempotency_key: randomUUID() };
    expect((await db.from("processing_jobs").insert(job)).error, `${who}: ${kind}`).not.toBeNull();
  }
  const { data: taken } = await db.rpc("claim_jobs", { p_limit: 1, p_lease_seconds: 1 });
  expect(taken, `${who}: took a job`).toBeNull();

  for (const { name, params } of functions) {
    // The same call with each of the victim's IDs in turn.
    for (const id of Object.values(pool)) {
      const args = Object.fromEntries(
        Object.entries(params).map(([param, property]) => {
          const named = pool[param.replace(/^p_/, "") as keyof typeof pool];
          return [param, property.format === "uuid" ? (named ?? id) : value(param, property)];
        }),
      );
      look(`${name}()`, (await db.rpc(name, args)).data);
      if (!Object.values(params).some(({ format }) => format === "uuid")) break;
    }
  }
  expect(leaks).toEqual([]);
  expect(await snapshot(target, tables), `${who} changed something`).toEqual(before);
}

/** Every page in the portal, with the victim's IDs in its address. */
function addresses({ pool }: Victim) {
  return readdirSync("src/app", { recursive: true })
    .map((path) => String(path).replaceAll("\\", "/"))
    .filter((path) => /(^|\/)(page\.tsx|route\.ts)$/.test(path) && !path.startsWith("api/"))
    .map(
      (path) => `/${path.replace(/(^|\/)(page\.tsx|route\.ts)$/, "").replace(/\([^)]+\)\//, "")}`,
    )
    .flatMap((path) =>
      path.includes("[")
        ? Object.values(pool).map((id) =>
            path
              .replace("projects/[id]", `projects/${pool.project}`)
              .replace("clients/[id]", `clients/${pool.organisation}`)
              .replace(/\[[^\]]+\]/g, id),
          )
        : [path],
    )
    .filter((path, i, all) => all.indexOf(path) === i);
}

async function visitAll(page: Page, target: Victim, who: string) {
  const seen: string[] = [];
  for (const path of addresses(target)) {
    const response = await page.request.get(path);
    const text = await response.text();
    if (text.includes(target.mark)) seen.push(`${who} saw ${path}`);
    if (response.status() >= 500) seen.push(`${who} broke ${path}: ${response.status()}`);
  }
  expect(seen).toEqual([]);
}

// Or every made-up draft would wait for review in the local portal for ever.
const made: string[] = [];
test.afterAll(async () => {
  await admin.from("projects").update({ archived_at: new Date().toISOString() }).in("id", made);
});

test.describe.configure({ timeout: 240_000 });

test("scenario E: one client cannot reach another's business in any way", async ({ browser }) => {
  const target = await victim(browser);
  const attacker = await seedProject();
  const page = await newPage(browser);
  await activate(page, attacker.client.path);
  await must(
    admin
      .from("client_memberships")
      .update({ can_approve: true })
      .eq("organisation_id", attacker.client.organisationId!),
  );
  await visitAll(page, target, "client");
  const db = browserClient();
  await must(db.auth.signInWithPassword({ email: attacker.client.email, password: PASSWORD }));
  await attack(db, target, "client");
  await page.context().close();
});

test("scenario E: nor can anyone who has not signed in", async ({ browser }) => {
  const target = await victim(browser);
  const page = await newPage(browser);
  await visitAll(page, target, "stranger");
  await attack(browserClient(), target, "stranger");
  await page.context().close();
});

test("scenario F: staff cannot reach a project they are not on", async ({ browser }) => {
  const target = await victim(browser);
  const page = await newPage(browser);
  const { email, secret } = await becomeAdmin(page, { role: "staff" });
  await visitAll(page, target, "staff");
  const db = browserClient();
  await must(db.auth.signInWithPassword({ email, password: PASSWORD }));
  // With a password alone, they reach nothing.
  await attack(db, target, "staff without a code");
  const factors = await must(db.auth.mfa.listFactors());
  await must(
    db.auth.mfa.challengeAndVerify({ factorId: factors!.totp[0]!.id, code: totp(secret) }),
  );
  await attack(db, target, "staff");
  await page.context().close();
});
