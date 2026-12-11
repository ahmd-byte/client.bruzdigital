import "server-only";
import { z } from "zod";
import { requireSuperAdmin } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import { describe } from "./describe";

const PAGE = 50;

const entrySchema = z.object({
  id: z.number(),
  occurred_at: z.string(),
  actor_id: z.string().nullable(),
  action: z.string(),
  entity_id: z.string().nullable(),
  details: z.record(
    z.string(),
    z.object({ from: z.unknown().optional(), to: z.unknown().optional() }),
  ),
});

const versionName = z.object({
  id: z.string(),
  number: z.number(),
  deliverables: z.object({ title: z.string() }),
});

/** The project a change belongs to, if any. */
const projectOf = ({ details }: z.infer<typeof entrySchema>) =>
  typeof details.project?.to === "string" ? details.project.to : null;

/** Newest first. `before` is the last id of the page above. */
export async function listAudit(before?: number) {
  await requireSuperAdmin();
  const supabase = await createClient();
  let query = supabase
    .from("audit_logs")
    .select("id, occurred_at, actor_id, action, entity_id, details")
    .order("id", { ascending: false })
    .limit(PAGE + 1);
  if (before) query = query.lt("id", before);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load the audit log: ${error.code}`);
  const entries = z.array(entrySchema).parse(data);
  const page = entries.slice(0, PAGE);

  const ids = [
    ...new Set(
      page.flatMap((e) => [e.actor_id, e.entity_id, projectOf(e)]).filter((id) => id !== null),
    ),
  ];
  const [people, clients, invitations, projects, milestones, updates, versions] = await Promise.all(
    [
      supabase.from("profiles").select("id, name:full_name").in("id", ids),
      supabase.from("client_organisations").select("id, name").in("id", ids),
      supabase.from("invitations").select("id, name:email").in("id", ids),
      supabase.from("projects").select("id, name").in("id", ids),
      supabase.from("milestones").select("id, name").in("id", ids),
      supabase.from("progress_updates").select("id, name:title").in("id", ids),
      supabase.from("deliverable_versions").select("id, number, deliverables(title)").in("id", ids),
    ],
  );
  const names = new Map<string, string>();
  for (const { data, error } of [people, clients, invitations, projects, milestones, updates]) {
    if (error) throw new Error(`Could not load names: ${error.code}`);
    for (const row of data) names.set(String(row.id), String(row.name));
  }
  if (versions.error) throw new Error(`Could not load names: ${versions.error.code}`);
  for (const row of z.array(versionName).parse(versions.data)) {
    names.set(row.id, `${row.deliverables.title}, version ${row.number}`);
  }

  return {
    entries: page.map((entry) => ({
      id: entry.id,
      at: entry.occurred_at,
      // Joining is always done by the person named, so saying who did it would repeat them.
      actor:
        /^(staff_members|client_memberships)\.insert$/.test(entry.action) ||
        entry.details.accepted_at
          ? undefined
          : entry.actor_id
            ? (names.get(entry.actor_id) ?? "Unknown person")
            : "System",
      what: describe(
        entry,
        names.get(entry.entity_id ?? "") ?? "a removed record",
        names.get(projectOf(entry) ?? ""),
      ),
    })),
    next: entries.length > PAGE ? page.at(-1)?.id : undefined,
  };
}
