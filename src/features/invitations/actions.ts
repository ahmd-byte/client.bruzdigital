"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuperAdmin } from "@/features/auth/session";
import type { FormState } from "@/lib/forms";
import { cancelInvitation, resendInvitation } from "./service";

export async function resend(id: string): Promise<FormState> {
  await requireSuperAdmin();
  const result = await resendInvitation(z.uuid().parse(id));
  revalidatePath("/admin", "layout");
  return result;
}

export async function cancel(id: string): Promise<FormState> {
  await requireSuperAdmin();
  const error = await cancelInvitation(z.uuid().parse(id));
  revalidatePath("/admin", "layout");
  return { error };
}
