"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireClient, requireSuperAdmin } from "@/features/auth/session";
import { invalid, kept, type FormState } from "@/lib/forms";
import {
  clientStatuses,
  invitePersonSchema,
  newClientSchema,
  notesSchema,
  profileSchema,
  type ClientStatus,
} from "./schemas";
import * as service from "./service";

const refresh = () => revalidatePath("/admin", "layout");
const outcome = (error: string | undefined, form: FormData): FormState =>
  error ? { error, values: kept(form) } : { notice: "Saved." };

export async function createNewClient(_: FormState, form: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const input = newClientSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const { error, link, id } = await service.createNewClient(input.data);
  if (error) return { error, values: kept(form) };
  refresh();
  return { link, values: { id: id ?? "", name: input.data.name } };
}

export async function saveDetails(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const input = profileSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.updateClient(z.uuid().parse(id), input.data);
  refresh();
  return outcome(error, form);
}

export async function saveNotes(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const input = notesSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.saveNotes(z.uuid().parse(id), input.data);
  refresh();
  return outcome(error, form);
}

export async function setStatus(id: string, status: ClientStatus): Promise<FormState> {
  await requireSuperAdmin();
  const error = await service.setClientStatus(
    z.uuid().parse(id),
    z.enum(clientStatuses).parse(status),
  );
  refresh();
  return { error };
}

export async function invitePerson(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const input = invitePersonSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const { error, link } = await service.invitePerson(z.uuid().parse(id), input.data);
  if (error) return { error, values: kept(form) };
  refresh();
  return { link };
}

const changeSchema = z.strictObject({
  status: z.enum(["active", "suspended"]).optional(),
  can_approve: z.boolean().optional(),
});

export async function changeMember(
  userId: string,
  changes: z.infer<typeof changeSchema>,
): Promise<FormState> {
  await requireSuperAdmin();
  const error = await service.updateMember(z.uuid().parse(userId), changeSchema.parse(changes));
  refresh();
  return { error };
}

/** The client editing its own business. `welcome` is the first visit, which moves on afterwards. */
export async function saveOwnProfile(
  welcome: boolean,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await requireClient();
  const input = profileSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  const error = await service.updateOwnProfile(input.data);
  revalidatePath("/client", "layout");
  if (!error && welcome) redirect("/client");
  return outcome(error, form);
}
