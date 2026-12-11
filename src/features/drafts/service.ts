import "server-only";
import { z } from "zod";
import { requireStaff, requireSuperAdmin } from "@/features/auth/session";
import { getProject, requireEditable } from "@/features/projects/service";
import type { updateSchema } from "@/features/updates/schemas";
import { aiProvider } from "@/lib/ai/provider";
import { draftSchema, evidenceSchema } from "@/lib/ai/schemas";
import { refusal } from "@/lib/db-error";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { frequencies, type settingsSchema } from "./schemas";

const missing = "That draft no longer exists, or you can’t change it. Reload the page.";
const notReady = "AI isn’t set up, so it can’t write drafts. You can still write updates yourself.";

const settingsRow = z.object({ enabled: z.boolean(), frequency: z.enum(frequencies) });
const runRow = z.object({
  status: z.enum(["queued", "drafted", "failed"]),
  error: z.string().nullable(),
});
const pendingRow = z.object({ id: z.string(), created_at: z.string(), output: draftSchema });

/** Where AI drafting stands on a project. */
export async function getDrafting(projectId: string) {
  await getProject(projectId);
  const supabase = await createClient();
  const [settings, runs, pending] = await Promise.all([
    supabase
      .from("project_ai_settings")
      .select("enabled, frequency")
      .eq("project_id", projectId)
      .maybeSingle(),
    supabase
      .from("ai_generation_runs")
      .select("status, error")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1),
    supabase
      .from("ai_update_drafts")
      .select("id, created_at, output")
      .eq("project_id", projectId)
      .eq("status", "pending")
      .maybeSingle(),
  ]);
  for (const { error } of [settings, runs, pending]) {
    if (error) throw new Error(`Could not load drafts: ${error.code}`);
  }
  const { enabled, frequency } = settings.data
    ? settingsRow.parse(settings.data)
    : { enabled: false, frequency: "daily" as const };
  return {
    ready: aiProvider() !== null,
    enabled,
    frequency,
    lastRun: z.array(runRow).parse(runs.data).at(0),
    pending: pending.data ? pendingRow.parse(pending.data) : undefined,
  };
}

const revisionRow = z.object({
  id: z.number(),
  editor_name: z.string(),
  created_at: z.string(),
  title: z.string(),
  summary: z.string(),
  done: z.string().nullable(),
  doing: z.string().nullable(),
  planned: z.string().nullable(),
  milestone_id: z.string().nullable(),
});

const draftRow = pendingRow.extend({
  ai_draft_revisions: z.array(revisionRow),
  model: z.string(),
  concerns: z.array(z.string()),
  ai_generation_runs: z.object({ evidence: z.object({ evidence: z.array(evidenceSchema) }) }),
});

/** The draft waiting for review, if there is one. */
export async function getPendingDraft(projectId: string) {
  await getProject(projectId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_update_drafts")
    .select(
      `id, created_at, output, model, concerns, ai_generation_runs(evidence),
       ai_draft_revisions(id, editor_name, created_at, title, summary, done, doing, planned,
         milestone_id)`,
    )
    .order("id", { referencedTable: "ai_draft_revisions", ascending: false })
    .eq("project_id", projectId)
    .eq("status", "pending")
    .maybeSingle();
  if (error) throw new Error(`Could not load the draft: ${error.code}`);
  if (!data) return null;
  const { ai_generation_runs: run, ai_draft_revisions: edits, ...draft } = draftRow.parse(data);
  return { ...draft, edits, evidence: run.evidence.evidence };
}

const waitingRow = z.object({
  id: z.string(),
  created_at: z.string(),
  model: z.string(),
  title: z.string(),
  projects: z.object({
    id: z.string(),
    name: z.string(),
    client_organisations: z.object({ name: z.string() }),
  }),
});

/** Drafts waiting for review on every project this member of staff is on, oldest first. */
export async function listPendingDrafts() {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_update_drafts")
    .select(
      "id, created_at, model, title:output->>title, projects!inner(id, name, archived_at, client_organisations(name))",
    )
    .eq("status", "pending")
    .is("projects.archived_at", null)
    .order("created_at");
  if (error) throw new Error(`Could not load drafts: ${error.code}`);
  return z.array(waitingRow).parse(data);
}

export async function saveSettings(
  projectId: string,
  { frequency }: z.infer<typeof settingsSchema>,
) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("project_ai_settings").upsert({
    project_id: projectId,
    // Off keeps whichever choice was made before.
    ...(frequency === "off" ? { enabled: false } : { enabled: true, frequency }),
  });
  if (error?.code === "42501") return "This project is archived, so it can’t be changed.";
  return refusal(error);
}

function failure(error: { code: string; message: string } | null) {
  if (error?.code === "42501") return missing;
  if (error?.code === "23503")
    return "That milestone is no longer on the project. Reload the page.";
  return refusal(error);
}

/** Anyone on the project may ask. */
export async function requestDraft(projectId: string, note: string | null) {
  await getProject(projectId);
  if (!aiProvider()) return notReady;
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_draft", { p_project: projectId, p_note: note });
  return failure(error);
}

async function finish(
  action: "publish_draft" | "save_draft_edits",
  projectId: string,
  draftId: string,
  input: z.infer<typeof updateSchema>,
) {
  await requireEditable(projectId);
  const supabase = await createClient();
  const { error } = await supabase.rpc(action, {
    p_draft: draftId,
    p_title: input.title,
    p_summary: input.summary,
    p_milestone: input.milestoneId,
    p_done: input.done,
    p_doing: input.doing,
    p_planned: input.planned,
  });
  return failure(error);
}

type Input = z.infer<typeof updateSchema>;

export const publishDraft = (projectId: string, draftId: string, input: Input) =>
  finish("publish_draft", projectId, draftId, input);

/** Keeps the edits without showing them to the client. */
export const saveEdits = (projectId: string, draftId: string, input: Input) =>
  finish("save_draft_edits", projectId, draftId, input);

export async function rejectDraft(projectId: string, draftId: string) {
  await requireEditable(projectId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("reject_draft", { p_draft: draftId });
  return failure(error);
}

const callRow = z.object({ cost_usd: z.number().nullable(), reserved_usd: z.number() });

/** Which AI is in use, and what it has cost since midnight in Malaysia. */
export async function getAiUsage() {
  await requireSuperAdmin();
  const supabase = await createClient();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(
    new Date(),
  );
  const { data, error } = await supabase
    .from("ai_calls")
    .select("cost_usd, reserved_usd")
    .gte("started_at", `${day}T00:00:00+08:00`);
  if (error) throw new Error(`Could not load AI usage: ${error.code}`);
  const calls = z.array(callRow).parse(data);
  return {
    model: aiProvider()?.model ?? null,
    calls: calls.length,
    spentUsd: calls.reduce((sum, call) => sum + (call.cost_usd ?? call.reserved_usd), 0),
    budgetUsd: env().AI_DAILY_BUDGET_USD,
  };
}
