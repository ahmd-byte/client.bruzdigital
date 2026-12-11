"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { landingPath } from "@/features/auth/access";
import { getAccess, requireStaff } from "@/features/auth/session";
import type { FormState } from "@/lib/forms";
import * as service from "./service";

async function requireSomeone() {
  const landing = landingPath(await getAccess());
  if (landing !== "/admin" && landing !== "/client") redirect(landing);
  return landing;
}

const refresh = (area: string) => revalidatePath(area, "layout");

export async function openNotification(id: string) {
  const area = await requireSomeone();
  const path = await service.openNotification(z.uuid().parse(id));
  refresh(area);
  redirect(path ?? `${area}/notifications`);
}

export async function markAllRead() {
  const area = await requireSomeone();
  await service.markAllRead();
  refresh(area);
}

export async function saveEmailSettings(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff();
  const error = await service.saveWanted(form.getAll("email").map(String));
  if (error) return { error };
  refresh("/admin");
  return { notice: "Saved." };
}
