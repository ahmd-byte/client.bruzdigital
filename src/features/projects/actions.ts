"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff, requireSuperAdmin } from "@/features/auth/session";
import { invalid, kept, type FormState } from "@/lib/forms";
import {
  newProjectSchema,
  planSchema,
  progressSchema,
  projectSchema,
  readPlan,
  statusSchema,
} from "./schemas";
import * as service from "./service";

const id = (value: unknown) => z.uuid().parse(value);
const refresh = () => {
  revalidatePath("/admin", "layout");
  revalidatePath("/client", "layout");
};

function finish(error: string | undefined, form: FormData): FormState {
  if (error) return { error, values: kept(form) };
  refresh();
  return { notice: "Saved." };
}

export async function createProject(_: FormState, form: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const input = newProjectSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const result = await service.createProject(input.data);
  if (result.error) return { error: result.error, values: kept(form) };
  refresh();
  redirect(`/admin/projects/${result.id}`);
}

export async function saveProject(
  projectId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const input = projectSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  return finish(await service.updateProject(id(projectId), input.data), form);
}

export async function changeStatus(
  projectId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const input = statusSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  return finish(await service.setProjectStatus(id(projectId), input.data.status), form);
}

export async function archive(projectId: string, archived: boolean): Promise<FormState> {
  await requireSuperAdmin();
  const error = await service.setArchived(id(projectId), z.boolean().parse(archived));
  refresh();
  return { error };
}

export async function addMember(
  projectId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const person = z.object({ userId: z.uuid("Choose a person.") });
  const input = person.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  return finish(await service.setMember(id(projectId), input.data.userId, "member"), form);
}

export async function makeLead(projectId: string, userId: string): Promise<FormState> {
  await requireSuperAdmin();
  const error = await service.setMember(id(projectId), id(userId), "lead");
  refresh();
  return { error };
}

export async function removeMember(projectId: string, userId: string): Promise<FormState> {
  await requireStaff();
  const error = await service.setMember(id(projectId), id(userId), null);
  refresh();
  return { error };
}

export async function savePlan(
  projectId: string,
  version: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const { plan, error } = readPlan(planSchema, form.get("plan"));
  if (!plan) return { error };
  const refused = await service.savePlan(id(projectId), z.string().parse(version), plan);
  if (refused) return { error: refused };
  refresh();
  redirect(`/admin/projects/${projectId}`);
}

export async function saveProgress(
  projectId: string,
  milestoneId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const input = progressSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const people = z.array(z.uuid()).max(50).parse(form.getAll("people"));
  return finish(
    await service.recordProgress(id(projectId), id(milestoneId), input.data, people),
    form,
  );
}
