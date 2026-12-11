import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getClaims, requireClient, requireStaff } from "@/features/auth/session";
import { getProject, requireEditable } from "@/features/projects/service";
import { refusal } from "@/lib/db-error";
import { detectType, MAX_FILE_BYTES, tidyFileName } from "@/lib/files";
import { createClient } from "@/lib/supabase/server";
import { newestFirst, versionStatuses } from "./rules";
import type { deliverableSchema, newDeliverableSchema, versionSchema } from "./schemas";

const missing = "That no longer exists, or you can’t change it. Reload the page.";
const BUCKET = "deliverables";

/** The database allows one answer per version, but hands it back as a list. */
const oneOrNone = <T extends z.ZodType>(schema: T) =>
  z
    .array(schema)
    .max(1)
    .transform((rows) => rows[0] ?? null);

const decisionSchema = z.object({
  decision: z.enum(["approved", "changes_requested"]),
  reviewer_name: z.string(),
  feedback: z.string().nullable(),
  decided_at: z.string(),
});
const fileSchema = z.object({ id: z.string(), name: z.string(), size: z.number() });

const summarySchema = z.object({
  id: z.string(),
  title: z.string(),
  projects: z.object({
    id: z.string(),
    name: z.string(),
    client_organisations: z.object({ name: z.string() }),
  }),
  deliverable_versions: z
    .array(
      z.object({
        id: z.string(),
        number: z.number(),
        status: z.enum(versionStatuses),
        due_date: z.string().nullable(),
        created_at: z.string(),
        submitted_at: z.string().nullable(),
        approval_decisions: oneOrNone(z.object({ decided_at: z.string() })),
      }),
    )
    .min(1)
    .transform(newestFirst),
});
export type DeliverableSummary = z.infer<typeof summarySchema>;

const detailSchema = summarySchema.extend({
  milestone_id: z.string().nullable(),
  // Null when there is none, or when it is hidden from whoever is reading.
  milestones: z.object({ name: z.string() }).nullable(),
  deliverable_versions: z
    .array(
      summarySchema.shape.deliverable_versions.in.element.extend({
        description: z.string(),
        instructions: z.string().nullable(),
        preview_url: z.string().nullable(),
        attachments: z.array(fileSchema),
        approval_decisions: oneOrNone(decisionSchema),
      }),
    )
    .min(1)
    .transform(newestFirst),
});
export type Deliverable = z.infer<typeof detailSchema>;
export type Version = Deliverable["deliverable_versions"][number];

const versionColumns = "id, number, status, due_date, created_at, submitted_at";
const projectColumns = "projects!inner(id, name, archived_at, client_organisations(name))";

/** Whatever the person signed in may see; the database decides. */
async function list(projectId?: string) {
  const supabase = await createClient();
  let query = supabase
    .from("deliverables")
    .select(
      `id, title, ${projectColumns},
       deliverable_versions!inner(${versionColumns}, approval_decisions(decided_at))`,
    )
    .order("created_at", { ascending: false });
  // An archived project's own page still shows its history.
  query = projectId ? query.eq("project_id", projectId) : query.is("projects.archived_at", null);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load approvals: ${error.code}`);
  return z.array(summarySchema).parse(data);
}

async function find(id: string, projectId?: string) {
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  let query = supabase
    .from("deliverables")
    .select(
      `id, title, milestone_id, milestones(name), ${projectColumns},
       deliverable_versions!inner(${versionColumns}, description, instructions, preview_url,
         attachments(id, name, size),
         approval_decisions(decision, reviewer_name, feedback, decided_at))`,
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "deliverable_versions.attachments" });
  if (projectId) query = query.eq("project_id", projectId);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(`Could not load this: ${error.code}`);
  if (!data) notFound();
  return detailSchema.parse(data);
}

// Staff ----------------------------------------------------------------------------------------

/** Everything on every project this member of staff is on, or on one of them. */
export async function listDeliverables(projectId?: string) {
  if (projectId) await getProject(projectId);
  else await requireStaff();
  return list(projectId);
}

export async function getDeliverable(projectId: string, id: string) {
  await getProject(projectId);
  return find(id, projectId);
}

/** Anyone on the project may prepare work; only a lead may send it. */
async function requirePreparable(projectId: string) {
  const project = await getProject(projectId);
  return project.archived_at === null;
}

function failure(error: { code: string; message: string } | null) {
  if (error?.code === "42501") return missing;
  if (error?.code === "23503")
    return "That milestone is no longer on the project. Reload the page.";
  if (error?.code === "23505") return "A new version is already being prepared. Reload the page.";
  return refusal(error);
}

const versionArgs = (input: z.infer<typeof versionSchema>) => ({
  p_description: input.description,
  p_instructions: input.instructions,
  p_preview_url: input.previewUrl,
  p_due_date: input.dueDate,
});

export async function createDeliverable(
  projectId: string,
  input: z.infer<typeof newDeliverableSchema>,
) {
  if (!(await requirePreparable(projectId))) return missing;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_deliverable", {
    p_id: input.id,
    p_project: projectId,
    p_title: input.title,
    p_milestone: input.milestoneId,
    ...versionArgs(input),
  });
  // The form was sent twice, so it is already saved.
  return error?.code === "23505" ? undefined : failure(error);
}

export async function startVersion(
  projectId: string,
  deliverableId: string,
  input: z.infer<typeof versionSchema>,
) {
  if (!(await requirePreparable(projectId))) return missing;
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_version", {
    p_deliverable: deliverableId,
    ...versionArgs(input),
  });
  return failure(error);
}

/** The title and milestone are ignored after the first version. */
export async function saveVersion(
  projectId: string,
  versionId: string,
  input: z.infer<typeof versionSchema> & Partial<z.infer<typeof deliverableSchema>>,
) {
  if (!(await requirePreparable(projectId))) return missing;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_version", {
    p_version: versionId,
    p_title: input.title ?? null,
    p_milestone: input.milestoneId ?? null,
    ...versionArgs(input),
  });
  return failure(error);
}

export async function discardVersion(projectId: string, versionId: string) {
  if (!(await requirePreparable(projectId))) return missing;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attachments")
    .select("path, deliverable_versions!inner(status)")
    .eq("version_id", versionId)
    .eq("deliverable_versions.status", "draft");
  if (error) return failure(error);
  if (data.length > 0) {
    const removed = await supabase.storage
      .from(BUCKET)
      .remove(data.map(({ path }) => String(path)));
    if (removed.error) return "The files couldn’t be removed. Try again.";
  }
  return failure((await supabase.rpc("discard_version", { p_version: versionId })).error);
}

export async function submitVersion(projectId: string, versionId: string) {
  await requireEditable(projectId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_version", { p_version: versionId });
  return failure(error);
}

// Files ----------------------------------------------------------------------------------------

export async function addFile(projectId: string, versionId: string, file: File) {
  const project = await getProject(projectId);
  if (project.archived_at) return missing;
  if (file.size > MAX_FILE_BYTES) return "Choose a file smaller than 4 MB.";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectType(bytes);
  if (!type) return "Choose a PNG, JPEG, WebP or PDF file.";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attachments")
    .insert({
      version_id: versionId,
      project_id: projectId,
      organisation_id: project.organisation_id,
      name: tidyFileName(file.name, type),
      type,
      size: bytes.length,
    })
    .select("id, path")
    .single();
  if (error?.code === "42501") {
    return "Each version can have up to 5 files, added before it’s sent. Reload the page.";
  }
  if (error?.code === "23503") return missing;
  if (error) return refusal(error);

  const stored = await supabase.storage
    .from(BUCKET)
    .upload(String(data.path), bytes, { contentType: type });
  if (!stored.error) return undefined;
  await supabase.from("attachments").delete().eq("id", data.id);
  return "The file couldn’t be saved. Try again.";
}

export async function removeFile(projectId: string, fileId: string) {
  await getProject(projectId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attachments")
    .select("path, deliverable_versions!inner(status)")
    .eq("id", fileId)
    .eq("project_id", projectId)
    .eq("deliverable_versions.status", "draft")
    .maybeSingle();
  if (error) return refusal(error);
  if (!data) return missing;
  const removed = await supabase.storage.from(BUCKET).remove([String(data.path)]);
  if (removed.error) return "The file couldn’t be removed. Try again.";
  return refusal((await supabase.from("attachments").delete().eq("id", fileId)).error);
}

/** A private address for a file that works for one minute. Null if they may not see it. */
export async function getFileUrl(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attachments")
    .select("path, name")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the file: ${error.code}`);
  if (!data) return null;
  const signed = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(String(data.path), 60, { download: String(data.name) });
  return signed.data?.signedUrl ?? null;
}

// Clients --------------------------------------------------------------------------------------

/** Work sent to the client, newest first. */
export async function listOwnDeliverables(projectId?: string) {
  await requireClient();
  return list(projectId);
}

export async function getOwnDeliverable(id: string) {
  await requireClient();
  return find(id);
}

/** Whether the person signed in may answer for their business. */
export async function canApprove() {
  await requireClient();
  const [supabase, claims] = await Promise.all([createClient(), getClaims()]);
  const { data, error } = await supabase
    .from("client_memberships")
    .select("can_approve")
    .eq("user_id", claims?.sub ?? "")
    .maybeSingle();
  if (error) throw new Error(`Could not load your access: ${error.code}`);
  return data?.can_approve === true;
}

export async function decide(
  versionId: string,
  decision: "approved" | "changes_requested",
  feedback: string | null,
) {
  await requireClient();
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_version", {
    p_version: versionId,
    p_decision: decision,
    p_feedback: feedback,
  });
  if (error?.code === "42501")
    return "You can’t answer this one. Ask a colleague who approves work.";
  return refusal(error);
}
