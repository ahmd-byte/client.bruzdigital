"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/features/auth/session";
import { invalid, kept, type FormState } from "@/lib/forms";
import { taskSchema } from "./schemas";
import * as service from "./service";

export async function saveTask(
  projectId: string,
  taskId: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireStaff();
  const input = taskSchema.safeParse({ assigneeId: "", ...Object.fromEntries(form) });
  if (!input.success) return invalid(input.error, form);
  const error = await service.saveTask(
    z.uuid().parse(projectId),
    z.uuid().nullable().parse(taskId),
    input.data,
  );
  if (error) return { error, values: kept(form) };
  revalidatePath("/admin", "layout");
  return { notice: "Saved." };
}

export async function deleteTask(projectId: string, taskId: string): Promise<FormState> {
  await requireStaff();
  const error = await service.deleteTask(z.uuid().parse(projectId), z.uuid().parse(taskId));
  revalidatePath("/admin", "layout");
  return { error };
}
