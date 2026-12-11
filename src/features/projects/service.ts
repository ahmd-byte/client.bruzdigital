import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { requireClient, requireStaff, requireSuperAdmin } from "@/features/auth/session";
import { refusal } from "@/lib/db-error";
import { pageRange } from "@/lib/paging";
import { createClient } from "@/lib/supabase/server";
import { projectStatuses, settleProgress, type ProjectStatus } from "./rules";
import type { newProjectSchema, Plan, progressSchema, projectSchema } from "./schemas";

const missing = "That record no longer exists, or you can’t change it. Reload the page.";

const milestoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  weight: z.number(),
  completion: z.number(),
  status: z.enum(["not_started", "in_progress", "completed"]),
  start_date: z.string().nullable(),
  target_date: z.string().nullable(),
  client_visible: z.boolean(),
});
export type Milestone = z.infer<typeof milestoneSchema>;

const summarySchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(projectStatuses),
  target_date: z.string().nullable(),
  archived_at: z.string().nullable(),
  progress: z.number().nullable(),
  client_organisations: z.object({ name: z.string() }),
  milestones: z.array(milestoneSchema.pick({ id: true, name: true, status: true })),
});

const summaryColumns = `id, name, status, target_date, archived_at, progress,
  client_organisations(name), milestones(id, name, status)`;

type Filter = {
  search?: string;
  status?: ProjectStatus;
  archived?: boolean;
  organisationId?: string;
  /** All of them, unless given. */
  page?: number;
};

async function list(filter: Filter = {}) {
  const supabase = await createClient();
  let query = supabase
    .from("projects")
    .select(summaryColumns)
    .order("created_at", { ascending: false })
    .order("id")
    .order("position", { referencedTable: "milestones" });
  query = filter.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (filter.status) query = query.eq("status", filter.status);
  if (filter.organisationId) query = query.eq("organisation_id", filter.organisationId);
  if (filter.search) {
    query = query.ilike("name", `%${filter.search.replace(/[\\%_]/g, "\\$&")}%`);
  }
  if (filter.page) query = query.range(...pageRange(filter.page));
  const { data, error } = await query;
  if (error) throw new Error(`Could not load projects: ${error.code}`);
  return z.array(summarySchema).parse(data);
}

/** Row security limits this to assigned projects, or all of them for a super admin. */
export async function listProjects(filter?: Filter) {
  await requireStaff();
  return list(filter);
}

/** The client's own projects, with only the milestones they may see. */
export async function listOwnProjects() {
  await requireClient();
  return list();
}

const ownRow = summarySchema.extend({
  description: z.string().nullable(),
  milestones: z.array(
    milestoneSchema.pick({
      id: true,
      name: true,
      description: true,
      status: true,
      target_date: true,
    }),
  ),
});

/** One of the client's own projects, or a 404. */
export async function getOwnProject(id: string) {
  await requireClient();
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select(
      `id, name, description, status, target_date, archived_at, progress,
       client_organisations(name), milestones(id, name, description, status, target_date)`,
    )
    .eq("id", id)
    .is("archived_at", null)
    .order("position", { referencedTable: "milestones" })
    .maybeSingle();
  if (error) throw new Error(`Could not load project: ${error.code}`);
  if (!data) notFound();
  return ownRow.parse(data);
}

const projectRow = summarySchema.extend({
  organisation_id: z.string(),
  description: z.string().nullable(),
  type: z.string(),
  start_date: z.string().nullable(),
  my_role: z.enum(["super_admin", "lead", "member"]),
  editable: z.boolean(),
  milestones: z.array(
    milestoneSchema.extend({ milestone_members: z.array(z.object({ user_id: z.string() })) }),
  ),
});

/** A project this member of staff is on, or a 404. */
export const getProject = cache(async (id: string) => {
  await requireStaff();
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select(
      `id, organisation_id, name, description, type, status, start_date, target_date, archived_at,
       progress, my_role, editable, client_organisations(name),
       milestones(id, name, description, weight, completion, status, start_date, target_date,
         client_visible, milestone_members(user_id))`,
    )
    .eq("id", id)
    .order("position", { referencedTable: "milestones" })
    .maybeSingle();
  if (error) throw new Error(`Could not load project: ${error.code}`);
  if (!data) notFound();
  return projectRow.parse(data);
});

/** For pages and actions only the lead or a super admin may use. */
export async function requireEditable(id: string) {
  const project = await getProject(id);
  if (!project.editable) redirect(`/admin/projects/${id}`);
  return project;
}

const personSchema = z.object({
  user_id: z.string(),
  full_name: z.string(),
  job_title: z.string().nullable(),
});

export async function getTeam(id: string) {
  await getProject(id);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("project_team", { p_project: id });
  if (error) throw new Error(`Could not load the team: ${error.code}`);
  return z.array(personSchema.extend({ role: z.enum(["lead", "member"]) })).parse(data);
}

/** Who is working on one of the client's own projects. The database leaves out staff IDs. */
export async function getOwnTeam(id: string) {
  await requireClient();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("project_team", { p_project: id });
  if (error) throw new Error(`Could not load the team: ${error.code}`);
  const member = personSchema.omit({ user_id: true }).extend({ role: z.enum(["lead", "member"]) });
  return z.array(member).parse(data);
}

export async function listAssignable(id: string) {
  await getProject(id);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assignable_staff", { p_project: id });
  if (error) throw new Error(`Could not load staff: ${error.code}`);
  return z.array(personSchema).parse(data);
}

export async function listTypes() {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_types").select("name").order("name");
  if (error) throw new Error(`Could not load types: ${error.code}`);
  return z
    .array(z.object({ name: z.string() }))
    .parse(data)
    .map(({ name }) => name);
}

export async function createProject(input: z.infer<typeof newProjectSchema>) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_project", {
    p_organisation: input.organisationId,
    p_name: input.name,
    p_type: input.type,
    p_lead: input.leadId,
    p_template: input.templateId,
    p_description: input.description,
    p_start: input.startDate,
    p_target: input.targetDate,
  });
  const refused = refusal(error);
  return refused ? { error: refused } : { id: z.string().parse(data) };
}

async function update(id: string, values: Record<string, unknown>) {
  await requireEditable(id);
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").update(values).eq("id", id).select("id");
  return refusal(error) ?? (data?.length ? undefined : missing);
}

export const updateProject = (id: string, input: z.infer<typeof projectSchema>) =>
  update(id, {
    name: input.name,
    type: input.type,
    description: input.description,
    start_date: input.startDate,
    target_date: input.targetDate,
  });

export const setProjectStatus = (id: string, status: ProjectStatus) => update(id, { status });

export async function setArchived(id: string, archived: boolean) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_project_archived", {
    p_project: id,
    p_archived: archived,
  });
  return refusal(error) ?? (data === true ? undefined : missing);
}

export async function setMember(id: string, userId: string, role: "lead" | "member" | null) {
  await requireEditable(id);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_project_member", {
    p_project: id,
    p_user: userId,
    p_role: role,
  });
  return refusal(error);
}

export async function getPlanVersion(id: string) {
  await requireEditable(id);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("plan_version", { p_project: id });
  if (error) throw new Error(`Could not load milestones: ${error.code}`);
  return z.string().parse(data);
}

export async function savePlan(id: string, version: string, plan: Plan) {
  await requireEditable(id);
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_milestones", {
    p_project: id,
    p_version: version,
    p_milestones: plan,
  });
  return refusal(error);
}

/** Also sets who is working on the milestone. */
export async function recordProgress(
  id: string,
  milestoneId: string,
  input: z.infer<typeof progressSchema>,
  people: string[],
) {
  await requireEditable(id);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("milestones")
    .update(settleProgress(input.status, input.completion))
    .eq("id", milestoneId)
    .eq("project_id", id)
    .select("id");
  const refused = refusal(error) ?? (data?.length ? undefined : missing);
  if (refused) return refused;

  const cleared = await supabase.from("milestone_members").delete().eq("milestone_id", milestoneId);
  if (cleared.error) return refusal(cleared.error);
  if (people.length === 0) return undefined;
  const { error: added } = await supabase
    .from("milestone_members")
    .insert(people.map((user_id) => ({ milestone_id: milestoneId, project_id: id, user_id })));
  // Someone was removed from the project while the form was open.
  if (added?.code === "23503") return "Someone you chose has left the project. Reload the page.";
  return refusal(added);
}
