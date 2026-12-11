"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuperAdmin } from "@/features/auth/session";
import { invite } from "@/features/invitations/service";
import { invalid, kept, type FormState } from "@/lib/forms";
import { editStaffSchema, inviteStaffSchema } from "./schemas";
import { updateStaff } from "./service";

const refresh = () => revalidatePath("/admin", "layout");

export async function inviteStaff(_: FormState, form: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const input = inviteStaffSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const { error, link } = await invite({ kind: "staff", ...input.data });
  if (error) return { error, values: kept(form) };
  refresh();
  return { link };
}

export async function editStaff(userId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const input = editStaffSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await updateStaff(z.uuid().parse(userId), {
    role: input.data.role,
    job_title: input.data.jobTitle,
  });
  refresh();
  return error ? { error, values: kept(form) } : { notice: "Saved." };
}

export async function setStaffStatus(
  userId: string,
  status: "active" | "suspended",
): Promise<FormState> {
  await requireSuperAdmin();
  const error = await updateStaff(z.uuid().parse(userId), {
    status: z.enum(["active", "suspended"]).parse(status),
  });
  refresh();
  return { error };
}
