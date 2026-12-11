"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireClient, requireStaff } from "@/features/auth/session";
import { invalid, kept, type FormState } from "@/lib/forms";
import {
  approveSchema,
  changesSchema,
  deliverableSchema,
  newDeliverableSchema,
  versionSchema,
} from "./schemas";
import * as service from "./service";

const id = (value: unknown) => z.uuid().parse(value);
const refresh = () => {
  revalidatePath("/admin", "layout");
  revalidatePath("/client", "layout");
};

function result(error: string | undefined, notice: string, form?: FormData): FormState {
  if (error) return { error, values: form && kept(form) };
  refresh();
  return { notice };
}

export async function createDeliverable(
  projectId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const project = id(projectId);
  const input = newDeliverableSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.createDeliverable(project, input.data);
  if (error) return { error, values: kept(form) };
  refresh();
  redirect(`/admin/projects/${project}/approvals/${input.data.id}`);
}

export async function startVersion(
  projectId: string,
  deliverableId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const input = versionSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.startVersion(id(projectId), id(deliverableId), input.data);
  return result(error, "Saved.", form);
}

export async function saveVersion(
  projectId: string,
  versionId: string,
  first: boolean,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const schema = z.boolean().parse(first) ? deliverableSchema : versionSchema;
  const input = schema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.saveVersion(id(projectId), id(versionId), input.data);
  return result(error, "Saved.", form);
}

export async function discardVersion(
  projectId: string,
  versionId: string,
  first: boolean,
): Promise<FormState> {
  await requireStaff();
  const project = id(projectId);
  const error = await service.discardVersion(project, id(versionId));
  if (error) return { error };
  refresh();
  // Nothing is left to show.
  if (first) redirect(`/admin/projects/${project}/approvals`);
  return {};
}

export async function submitVersion(projectId: string, versionId: string): Promise<FormState> {
  await requireStaff();
  return result(await service.submitVersion(id(projectId), id(versionId)), "Sent.");
}

export async function addFile(
  projectId: string,
  versionId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { fields: { file: "Choose a file." } };
  const error = await service.addFile(id(projectId), id(versionId), file);
  return error ? { fields: { file: error } } : result(undefined, "Added.");
}

export async function removeFile(projectId: string, fileId: string): Promise<FormState> {
  await requireStaff();
  return result(await service.removeFile(id(projectId), id(fileId)), "Removed.");
}

export async function approve(versionId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireClient();
  const input = approveSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.decide(id(versionId), "approved", input.data.feedback);
  return result(error, "Approved.", form);
}

export async function requestChanges(
  versionId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireClient();
  const input = changesSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.decide(id(versionId), "changes_requested", input.data.feedback);
  return result(error, "Sent.", form);
}
