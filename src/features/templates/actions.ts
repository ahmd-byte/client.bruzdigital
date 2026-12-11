"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSuperAdmin } from "@/features/auth/session";
import { readPlan, templatePlanSchema } from "@/features/projects/schemas";
import { invalid, kept, requiredText, type FormState } from "@/lib/forms";
import * as service from "./service";

const refresh = () => revalidatePath("/admin", "layout");
const nameSchema = z.object({ name: requiredText(120, "Enter a name.") });
const typeSchema = z.object({ name: requiredText(80, "Enter a name.") });

export async function saveTemplate(
  id: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireSuperAdmin();
  const input = nameSchema.safeParse({ name: form.get("name") });
  if (!input.success) return invalid(input.error, form);
  const { plan, error } = readPlan(templatePlanSchema, form.get("plan"));
  if (!plan) return { error, values: kept(form) };
  const refused = await service.saveTemplate(z.uuid().nullable().parse(id), input.data.name, plan);
  if (refused) return { error: refused, values: kept(form) };
  refresh();
  redirect("/admin/templates");
}

export async function deleteTemplate(id: string): Promise<FormState> {
  await requireSuperAdmin();
  const error = await service.deleteTemplate(z.uuid().parse(id));
  refresh();
  return { error };
}

export async function addType(_: FormState, form: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const input = typeSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.addType(input.data.name);
  if (error) return { error, values: kept(form) };
  refresh();
  return { notice: "Added." };
}

export async function removeType(name: string): Promise<FormState> {
  await requireSuperAdmin();
  const error = await service.removeType(z.string().max(80).parse(name));
  refresh();
  return { error };
}
