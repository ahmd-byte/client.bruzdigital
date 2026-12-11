import "server-only";
import { z } from "zod";
import { requireClient } from "@/features/auth/session";
import { getProject, requireEditable } from "@/features/projects/service";
import { refusal } from "@/lib/db-error";
import { createClient } from "@/lib/supabase/server";
import type { newUpdateSchema, updateSchema } from "./schemas";

const missing = "That update no longer exists, or you can’t change it. Reload the page.";

const rowSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  done: z.string().nullable(),
  doing: z.string().nullable(),
  planned: z.string().nullable(),
  published_at: z.string(),
  author_name: z.string().nullable(),
  // Null when there is none, or when it is hidden from whoever is reading.
  milestones: z.object({ name: z.string() }).nullable(),
});
const columns =
  "id, title, summary, done, doing, planned, published_at, author_name, milestones(name)";

const staffSchema = rowSchema.extend({
  milestone_id: z.string().nullable(),
  withdrawn_at: z.string().nullable(),
});
export type Update = z.infer<typeof staffSchema>;

/** Newest first, including updates that were taken back. */
export async function listUpdates(projectId: string) {
  await getProject(projectId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("progress_updates")
    .select(`${columns}, milestone_id, withdrawn_at`)
    .eq("project_id", projectId)
    .order("published_at", { ascending: false });
  if (error) throw new Error(`Could not load updates: ${error.code}`);
  return z.array(staffSchema).parse(data);
}

const ownSchema = rowSchema.extend({ projects: z.object({ id: z.string(), name: z.string() }) });
export type OwnUpdate = z.infer<typeof ownSchema>;

type Wanted = { limit: number; projectId?: string; before?: string };

/** The client's own updates, newest first. `before` is the date of the last one already shown. */
export async function listOwnUpdates({ limit, projectId, before }: Wanted) {
  await requireClient();
  const supabase = await createClient();
  let query = supabase
    .from("progress_updates")
    .select(`${columns}, projects(id, name)`)
    .order("published_at", { ascending: false })
    .limit(limit + 1);
  if (projectId) query = query.eq("project_id", projectId);
  if (before) query = query.lt("published_at", before);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load updates: ${error.code}`);
  const found = z.array(ownSchema).parse(data);
  const updates = found.slice(0, limit);
  return { updates, next: found.length > limit ? updates.at(-1)?.published_at : undefined };
}

const toRow = (input: z.infer<typeof updateSchema>) => ({
  title: input.title,
  summary: input.summary,
  milestone_id: input.milestoneId,
  done: input.done,
  doing: input.doing,
  planned: input.planned,
});

function failure(error: { code: string; message: string } | null) {
  if (error?.code === "23503")
    return "That milestone is no longer on the project. Reload the page.";
  if (error?.code === "42501") return missing;
  return refusal(error);
}

export async function publishUpdate(projectId: string, input: z.infer<typeof newUpdateSchema>) {
  const project = await requireEditable(projectId);
  const supabase = await createClient();
  const { error } = await supabase.from("progress_updates").insert({
    id: input.id,
    project_id: projectId,
    organisation_id: project.organisation_id,
    ...toRow(input),
  });
  if (error?.code === "23505") return "This update is already published. Reload the page.";
  return failure(error);
}

async function change(projectId: string, updateId: string, values: Record<string, unknown>) {
  await requireEditable(projectId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("progress_updates")
    .update(values)
    .eq("id", updateId)
    .eq("project_id", projectId)
    .select("id");
  return failure(error) ?? (data?.length ? undefined : missing);
}

export const correctUpdate = (
  projectId: string,
  updateId: string,
  input: z.infer<typeof updateSchema>,
) => change(projectId, updateId, toRow(input));

export const setWithdrawn = (projectId: string, updateId: string, withdrawn: boolean) =>
  change(projectId, updateId, { withdrawn_at: withdrawn ? new Date().toISOString() : null });
