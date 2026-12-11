import "server-only";
import { z } from "zod";
import { requireStaff, requireSuperAdmin } from "@/features/auth/session";
import { refusal } from "@/lib/db-error";
import { createClient } from "@/lib/supabase/server";

const templateSchema = z.object({
  id: z.string(),
  name: z.string(),
  project_template_milestones: z.array(z.object({ name: z.string(), weight: z.number() })),
});

export async function listTemplates(id?: string) {
  await requireStaff();
  const supabase = await createClient();
  let query = supabase
    .from("project_templates")
    .select("id, name, project_template_milestones(name, weight)")
    .order("name")
    .order("position", { referencedTable: "project_template_milestones" });
  if (id) query = query.eq("id", id);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load templates: ${error.code}`);
  return z.array(templateSchema).parse(data);
}

export async function saveTemplate(
  id: string | null,
  name: string,
  milestones: { name: string; weight: number }[],
) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_template", {
    p_id: id,
    p_name: name,
    p_milestones: milestones,
  });
  return refusal(error);
}

export async function deleteTemplate(id: string) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("project_templates").delete().eq("id", id);
  return refusal(error);
}

export async function addType(name: string) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("project_types").insert({ name });
  if (error?.code === "23505") return "That type already exists.";
  return refusal(error);
}

export async function removeType(name: string) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("project_types").delete().eq("name", name);
  if (error?.code === "23503") return "A project uses this type, so it can’t be removed.";
  return refusal(error);
}
