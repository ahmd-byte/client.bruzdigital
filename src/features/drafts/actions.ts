"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff, requireSuperAdmin } from "@/features/auth/session";
import { updateSchema } from "@/features/updates/schemas";
import { invalid, kept, type FormState } from "@/lib/forms";
import { requestSchema, settingsSchema } from "./schemas";
import * as service from "./service";

const id = (value: unknown) => z.uuid().parse(value);
const refresh = () => {
  revalidatePath("/admin", "layout");
  revalidatePath("/client", "layout");
};

export async function saveSettings(
  projectId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireSuperAdmin();
  const input = settingsSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.saveSettings(id(projectId), input.data);
  if (error) return { error, values: kept(form) };
  refresh();
  return { notice: "Saved." };
}

export async function requestDraft(
  projectId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const input = requestSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.requestDraft(id(projectId), input.data.note);
  if (error) return { error, values: kept(form) };
  refresh();
  return { notice: "Asked for." };
}

/** Publishes a draft, or only saves the edits to it. */
export async function publishDraft(
  projectId: string,
  draftId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const project = id(projectId);
  const input = updateSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const saving = form.get("intent") === "save";
  const finish = saving ? service.saveEdits : service.publishDraft;
  const error = await finish(project, id(draftId), input.data);
  if (error) return { error, values: kept(form) };
  refresh();
  if (saving) return { notice: "Edits saved. The client can’t see them yet.", values: kept(form) };
  redirect(`/admin/projects/${project}/updates`);
}

export async function rejectDraft(projectId: string, draftId: string): Promise<FormState> {
  await requireStaff();
  const project = id(projectId);
  const error = await service.rejectDraft(project, id(draftId));
  if (error) return { error };
  refresh();
  redirect(`/admin/projects/${project}/updates`);
}
