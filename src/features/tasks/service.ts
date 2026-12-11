import "server-only";
import { z } from "zod";
import { getClaims, requireStaff } from "@/features/auth/session";
import { getProject, requireEditable } from "@/features/projects/service";
import { refusal } from "@/lib/db-error";
import { createClient } from "@/lib/supabase/server";
import { taskPriority, type taskSchema, taskStatus } from "./schemas";

const missing = "That task no longer exists, or you can’t change it. Reload the page.";

const rowSchema = z.object({
  id: z.string(),
  milestone_id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  notes: z.string().nullable(),
  status: taskStatus,
  priority: taskPriority,
  assignee_id: z.string().nullable(),
  due_date: z.string().nullable(),
  github_url: z.string().nullable(),
});
export type Task = z.infer<typeof rowSchema>;

export async function listTasks(projectId: string) {
  await getProject(projectId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select(
      "id, milestone_id, title, description, notes, status, priority, assignee_id, due_date, github_url",
    )
    .eq("project_id", projectId)
    .order("due_date", { nullsFirst: false })
    .order("created_at");
  if (error) throw new Error(`Could not load tasks: ${error.code}`);
  return z.array(rowSchema).parse(data);
}

const mineSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: taskStatus,
  due_date: z.string().nullable(),
  projects: z.object({ id: z.string(), name: z.string(), archived_at: z.string().nullable() }),
});

/** Unfinished tasks given to whoever is signed in, most urgent date first. */
export async function listMyTasks() {
  await requireStaff();
  const claims = await getClaims();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, title, status, due_date, projects(id, name, archived_at)")
    .eq("assignee_id", claims?.sub ?? "")
    .neq("status", "completed")
    .order("due_date", { nullsFirst: false });
  if (error) throw new Error(`Could not load tasks: ${error.code}`);
  return z
    .array(mineSchema)
    .parse(data)
    .filter(({ projects }) => projects.archived_at === null);
}

/** Leads may save any task. Members may save only their own, which stay theirs. */
export async function saveTask(
  projectId: string,
  taskId: string | null,
  input: z.infer<typeof taskSchema>,
) {
  const project = await getProject(projectId);
  const self = (await getClaims())?.sub ?? "";
  if (project.archived_at) return "This project is archived.";
  const values = {
    milestone_id: input.milestoneId,
    title: input.title,
    status: input.status,
    priority: input.priority,
    assignee_id: project.editable ? input.assigneeId : self,
    due_date: input.dueDate,
    github_url: input.githubUrl,
    description: input.description,
    notes: input.notes,
  };

  const supabase = await createClient();
  let query = taskId
    ? supabase.from("tasks").update(values).eq("id", taskId).eq("project_id", projectId)
    : supabase.from("tasks").insert({ project_id: projectId, ...values });
  if (taskId && !project.editable) query = query.eq("assignee_id", self);
  const { data, error } = await query.select("id");
  if (error?.code === "23503") {
    return "That milestone or person is no longer on the project. Reload the page.";
  }
  if (error?.code === "42501") return missing;
  return refusal(error) ?? (data?.length ? undefined : missing);
}

export async function deleteTask(projectId: string, taskId: string) {
  await requireEditable(projectId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("project_id", projectId)
    .select("id");
  return refusal(error) ?? (data?.length ? undefined : missing);
}
