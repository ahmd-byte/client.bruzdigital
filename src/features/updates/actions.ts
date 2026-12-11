"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/features/auth/session";
import { invalid, kept, type FormState } from "@/lib/forms";
import { newUpdateSchema, updateSchema } from "./schemas";
import * as service from "./service";

const id = (value: unknown) => z.uuid().parse(value);
const refresh = () => {
  revalidatePath("/admin", "layout");
  revalidatePath("/client", "layout");
};

export async function publishUpdate(
  projectId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const input = newUpdateSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.publishUpdate(id(projectId), input.data);
  if (error) return { error, values: kept(form) };
  refresh();
  return { notice: "Published." };
}

export async function correctUpdate(
  projectId: string,
  updateId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const input = updateSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.correctUpdate(id(projectId), id(updateId), input.data);
  if (error) return { error, values: kept(form) };
  refresh();
  return { notice: "Saved." };
}

export async function withdrawUpdate(
  projectId: string,
  updateId: string,
  withdrawn: boolean,
): Promise<FormState> {
  await requireStaff();
  const value = z.boolean().parse(withdrawn);
  const error = await service.setWithdrawn(id(projectId), id(updateId), value);
  refresh();
  return { error };
}
