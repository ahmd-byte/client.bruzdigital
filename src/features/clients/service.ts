import "server-only";
import { z } from "zod";
import { requireClient, requireSuperAdmin } from "@/features/auth/session";
import { deliver, invite, type Sent } from "@/features/invitations/service";
import { refusal } from "@/lib/db-error";
import { createClient } from "@/lib/supabase/server";
import { pageRange } from "@/lib/paging";
import { createToken, hashToken } from "@/lib/tokens";
import {
  clientStatuses,
  type ClientStatus,
  type invitePersonSchema,
  type newClientSchema,
  type notesSchema,
  type Profile,
} from "./schemas";

const missing = "That record no longer exists. Reload the page.";

const rowSchema = z.object({
  id: z.string(),
  name: z.string(),
  industry: z.string().nullable(),
  status: z.enum(clientStatuses),
  created_at: z.string(),
});

const clientSchema = rowSchema.extend({
  description: z.string().nullable(),
  website: z.string().nullable(),
  objectives: z.string().nullable(),
  client_internal_notes: z
    .object({
      contact_name: z.string().nullable(),
      contact_phone: z.string().nullable(),
      notes: z.string().nullable(),
    })
    .nullable(),
  client_memberships: z.array(
    z.object({
      user_id: z.string(),
      can_approve: z.boolean(),
      status: z.enum(["active", "suspended"]),
      profiles: z.object({ full_name: z.string(), email: z.string() }),
    }),
  ),
});

/** Archived clients are left out unless asked for. All of them, unless given a page. */
export async function listClients(filter: {
  search?: string;
  status?: ClientStatus;
  page?: number;
}) {
  await requireSuperAdmin();
  const supabase = await createClient();
  let query = supabase
    .from("client_organisations")
    .select("id, name, industry, status, created_at")
    .order("name")
    .order("id");
  query = filter.status ? query.eq("status", filter.status) : query.neq("status", "archived");
  if (filter.search) {
    query = query.ilike("name", `%${filter.search.replace(/[\\%_]/g, "\\$&")}%`);
  }
  if (filter.page) query = query.range(...pageRange(filter.page));
  const { data, error } = await query;
  if (error) throw new Error(`Could not load clients: ${error.code}`);
  return z.array(rowSchema).parse(data);
}

export async function getClient(id: string) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_organisations")
    .select(
      `id, name, industry, status, created_at, description, website, objectives,
       client_internal_notes(contact_name, contact_phone, notes),
       client_memberships(user_id, can_approve, status, profiles(full_name, email))`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load client: ${error.code}`);
  return clientSchema.nullable().parse(data);
}

export async function createNewClient(
  input: z.infer<typeof newClientSchema>,
): Promise<Sent & { id?: string }> {
  await requireSuperAdmin();
  const token = createToken();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_client", {
    p_name: input.name,
    p_contact_name: input.fullName,
    p_email: input.email,
    p_token_hash: hashToken(token),
    p_phone: input.phone,
    p_industry: input.industry,
    p_notes: input.notes,
  });
  const refused = refusal(error);
  if (refused) return { error: refused };
  const sent = await deliver(token, { ...input, organisation: input.name });
  return { ...sent, id: z.string().parse(data) };
}

export async function updateClient(id: string, input: Profile) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_organisations")
    .update(input)
    .eq("id", id)
    .select("id");
  return refusal(error) ?? (data?.length ? undefined : missing);
}

export async function setClientStatus(id: string, status: ClientStatus) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_organisations")
    .update({ status })
    .eq("id", id)
    .select("id");
  return refusal(error) ?? (data?.length ? undefined : missing);
}

export async function saveNotes(id: string, input: z.infer<typeof notesSchema>) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const values = {
    contact_name: input.contactName,
    contact_phone: input.phone,
    notes: input.notes,
  };
  const { data, error } = await supabase
    .from("client_internal_notes")
    .update(values)
    .eq("organisation_id", id)
    .select("organisation_id");
  const refused = refusal(error);
  if (refused || data?.length) return refused;
  // Clients made outside the form have no notes yet.
  const added = await supabase
    .from("client_internal_notes")
    .insert({ organisation_id: id, ...values });
  return refusal(added.error);
}

export async function invitePerson(
  id: string,
  input: z.infer<typeof invitePersonSchema>,
): Promise<Sent> {
  const client = await getClient(id);
  if (!client) return { error: missing };
  return invite({ ...input, kind: "client", organisationId: id, organisation: client.name });
}

export async function updateMember(
  userId: string,
  changes: { status?: "active" | "suspended"; can_approve?: boolean },
) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_memberships")
    .update(changes)
    .eq("user_id", userId)
    .select("user_id");
  return refusal(error) ?? (data?.length ? undefined : missing);
}

// The client's own side ------------------------------------------------------------------------

const profileRow = clientSchema.pick({
  name: true,
  industry: true,
  description: true,
  website: true,
  objectives: true,
});

/** Row security returns only the caller's own organisation. */
export async function getOwnProfile() {
  await requireClient();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_organisations")
    .select("name, industry, description, website, objectives")
    .single();
  if (error) throw new Error(`Could not load profile: ${error.code}`);
  return profileRow.parse(data);
}

export async function updateOwnProfile(input: Profile) {
  await requireClient();
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_business_profile", {
    p_name: input.name,
    p_industry: input.industry,
    p_description: input.description,
    p_website: input.website,
    p_objectives: input.objectives,
  });
  return refusal(error);
}
