"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuperAdmin } from "@/features/auth/session";
import { invalid, kept, type FormState } from "@/lib/forms";
import { branchesSchema, repositorySchema } from "./schemas";
import * as service from "./service";

const id = (value: unknown) => z.uuid().parse(value);
const refresh = () => revalidatePath("/admin", "layout");

export async function connect(projectId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const input = repositorySchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.connect(id(projectId), input.data);
  if (error) return { error, values: kept(form) };
  refresh();
  return { notice: "Connected." };
}

export async function saveBranches(
  projectId: string,
  repositoryId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireSuperAdmin();
  const input = branchesSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.saveBranches(id(projectId), id(repositoryId), input.data.branches);
  if (error) return { error, values: kept(form) };
  refresh();
  return { notice: "Saved." };
}

export async function disconnect(projectId: string, repositoryId: string): Promise<FormState> {
  await requireSuperAdmin();
  const error = await service.disconnect(id(projectId), id(repositoryId));
  refresh();
  return { error };
}

export async function retryJob(jobId: string): Promise<FormState> {
  await requireSuperAdmin();
  const error = await service.retryJob(id(jobId));
  refresh();
  return { error };
}
