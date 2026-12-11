import "server-only";
import { z } from "zod";
import { requireSuperAdmin } from "@/features/auth/session";
import { getProject } from "@/features/projects/service";
import { refusal } from "@/lib/db-error";
import { env } from "@/lib/env";
import { activityKinds } from "@/lib/github/events";
import { createClient } from "@/lib/supabase/server";
import type { repositorySchema } from "./schemas";

const missing = "That repository is no longer connected. Reload the page.";

const rowSchema = z.object({
  id: z.string(),
  full_name: z.string(),
  branches: z.array(z.string()),
  last_event_at: z.string().nullable(),
});
const columns = "id, full_name, branches, last_event_at";

export async function listRepositories(projectId: string) {
  await getProject(projectId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_repositories")
    .select(columns)
    .eq("project_id", projectId)
    .order("full_name");
  if (error) throw new Error(`Could not load repositories: ${error.code}`);
  return z.array(rowSchema).parse(data);
}

const activitySchema = z.object({
  id: z.string(),
  kind: z.enum(activityKinds),
  title: z.string(),
  number: z.number().nullable(),
  branch: z.string().nullable(),
  happened_at: z.string(),
});

/** The newest activity on a project. */
export async function listActivity(projectId: string) {
  await getProject(projectId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("github_activity")
    .select("id, kind, title, number, branch, happened_at")
    .eq("project_id", projectId)
    .order("happened_at", { ascending: false })
    .order("position", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Could not load activity: ${error.code}`);
  return z.array(activitySchema).parse(data);
}

export async function connect(projectId: string, input: z.infer<typeof repositorySchema>) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("project_repositories")
    .insert({ project_id: projectId, full_name: input.fullName, branches: input.branches });
  if (error?.code === "23505") return "That repository is already connected to a project.";
  if (error?.code === "42501") return "This project is archived, so it can’t be changed.";
  return refusal(error);
}

export async function saveBranches(projectId: string, id: string, branches: string[]) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_repositories")
    .update({ branches })
    .eq("id", id)
    .eq("project_id", projectId)
    .select("id");
  return refusal(error) ?? (data?.length ? undefined : missing);
}

export async function disconnect(projectId: string, id: string) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_repositories")
    .delete()
    .eq("id", id)
    .eq("project_id", projectId)
    .select("id");
  return refusal(error) ?? (data?.length ? undefined : missing);
}

const connectedSchema = rowSchema.extend({
  projects: z.object({ id: z.string(), name: z.string() }),
});
const jobSchema = z.object({
  id: z.string(),
  kind: z.string(),
  attempts: z.number(),
  last_error: z.string().nullable(),
  finished_at: z.string().nullable(),
});

/** How the GitHub connection and background work are doing. */
export async function getIntegrations() {
  await requireSuperAdmin();
  const supabase = await createClient();
  const [repositories, failed, waiting] = await Promise.all([
    supabase
      .from("project_repositories")
      .select(`${columns}, projects(id, name)`)
      .order("full_name"),
    supabase
      .from("processing_jobs")
      .select("id, kind, attempts, last_error, finished_at")
      .eq("status", "dead")
      .order("finished_at", { ascending: false })
      .limit(20),
    supabase
      .from("processing_jobs")
      .select("run_after", { count: "exact" })
      .in("status", ["queued", "running"])
      .order("run_after")
      .limit(1),
  ]);
  for (const { error } of [repositories, failed, waiting]) {
    if (error) throw new Error(`Could not load integrations: ${error.code}`);
  }
  const [oldest] = z.array(z.object({ run_after: z.string() })).parse(waiting.data);
  return {
    receiving: Boolean(env().GITHUB_WEBHOOK_SECRET),
    runnerReady: Boolean(env().JOB_RUNNER_SECRET),
    repositories: z.array(connectedSchema).parse(repositories.data),
    failed: z.array(jobSchema).parse(failed.data),
    waiting: waiting.count ?? 0,
    oldestDue: oldest?.run_after ?? null,
  };
}

export async function retryJob(id: string) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("retry_job", { p_id: id });
  return (
    refusal(error) ?? (data === true ? undefined : "That job is no longer waiting for a retry.")
  );
}
