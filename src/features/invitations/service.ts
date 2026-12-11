import "server-only";
import { z } from "zod";
import { requireSuperAdmin } from "@/features/auth/session";
import { refusal } from "@/lib/db-error";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createToken, hashToken } from "@/lib/tokens";
import { invitationEmail } from "./email";

const invitationSchema = z
  .object({
    email: z.string(),
    fullName: z.string(),
    kind: z.enum(["client", "staff"]),
    organisation: z.string().nullable(),
    orphanUserId: z.string().nullable(),
  })
  .nullable();

/** Looks, without using the invitation up. Null if expired, used, cancelled or unknown. */
export async function findInvitation(token: string) {
  const { data, error } = await createAdminClient().rpc("find_invitation", {
    p_token_hash: hashToken(token),
  });
  if (error) throw new Error(`Could not read invitation: ${error.code}`);
  return invitationSchema.parse(data);
}

type Result =
  | { ok: true; email: string; kind: "client" | "staff" }
  | { ok: false; reason: "invalid" | "weak-password" };

export async function acceptInvitation(input: {
  token: string;
  fullName: string;
  password: string;
}): Promise<Result> {
  const invitation = await findInvitation(input.token);
  if (!invitation) return { ok: false, reason: "invalid" };

  const admin = createAdminClient();
  const { password } = input;
  const { email, orphanUserId } = invitation;

  // Holding the emailed token proves the person owns the address.
  const { data, error } = orphanUserId
    ? await admin.auth.admin.updateUserById(orphanUserId, { password, email_confirm: true })
    : await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) {
    if (error.code === "weak_password") return { ok: false, reason: "weak-password" };
    throw new Error(`Could not create account: ${error.code}`);
  }

  const accepted = await admin.rpc("accept_invitation", {
    p_token_hash: hashToken(input.token),
    p_user_id: data.user.id,
    p_full_name: input.fullName,
  });
  if (accepted.data !== true) {
    // Fails harmlessly if the account turned out to be in use.
    if (!orphanUserId) await admin.auth.admin.deleteUser(data.user.id);
    if (accepted.error) throw new Error(`Could not accept invitation: ${accepted.error.code}`);
    return { ok: false, reason: "invalid" };
  }
  return { ok: true, email, kind: invitation.kind };
}

export type Sent = { link: string; error?: undefined } | { error: string; link?: undefined };

/** Emails the link and returns it, so it can also be passed on by hand. */
export async function deliver(
  token: string,
  to: { email: string; fullName: string; organisation: string | null },
): Promise<Sent> {
  const link = new URL(`/invite/${token}`, env().NEXT_PUBLIC_APP_URL).href;
  try {
    await sendEmail(invitationEmail({ ...to, to: to.email, link }), hashToken(token));
  } catch {
    // Never with the address or link. The person inviting gets the link either way.
    console.warn("An invitation email was not sent.");
  }
  return { link };
}

const openSchema = z.object({
  id: z.string(),
  kind: z.enum(["client", "staff"]),
  email: z.string(),
  full_name: z.string(),
  organisation_id: z.string().nullable(),
  can_approve: z.boolean(),
  staff_role: z.enum(["super_admin", "staff"]).nullable(),
  job_title: z.string().nullable(),
  expires_at: z.string(),
  client_organisations: z.object({ name: z.string() }).nullable(),
});
export type OpenInvitation = z.infer<typeof openSchema>;

/** Not yet accepted or cancelled. Includes expired ones, which can be sent again. */
export async function listOpenInvitations(
  filter: { id?: string; kind?: "client" | "staff"; organisationId?: string } = {},
) {
  await requireSuperAdmin();
  const supabase = await createClient();
  let query = supabase
    .from("invitations")
    .select(
      "id, kind, email, full_name, organisation_id, can_approve, staff_role, job_title, expires_at, client_organisations(name)",
    )
    .is("accepted_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (filter.id) query = query.eq("id", filter.id);
  if (filter.kind) query = query.eq("kind", filter.kind);
  if (filter.organisationId) query = query.eq("organisation_id", filter.organisationId);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load invitations: ${error.code}`);
  return z.array(openSchema).parse(data);
}

export async function invite(
  person: { email: string; fullName: string } & (
    | { kind: "client"; organisationId: string; organisation: string; canApprove: boolean }
    | { kind: "staff"; role: "super_admin" | "staff"; jobTitle: string | null }
  ),
): Promise<Sent> {
  await requireSuperAdmin();
  const token = createToken();
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_invitation", {
    p_kind: person.kind,
    p_email: person.email,
    p_full_name: person.fullName,
    p_token_hash: hashToken(token),
    ...(person.kind === "client"
      ? { p_organisation_id: person.organisationId, p_can_approve: person.canApprove }
      : { p_staff_role: person.role, p_job_title: person.jobTitle }),
  });
  const refused = refusal(error);
  if (refused) return { error: refused };
  return deliver(token, {
    ...person,
    organisation: person.kind === "client" ? person.organisation : null,
  });
}

const gone = "That invitation has already been used or cancelled.";

/** Makes a new link. The old one stops working. */
export async function resendInvitation(id: string): Promise<Sent> {
  const [old] = await listOpenInvitations({ id });
  if (!old) return { error: gone };
  const person = { email: old.email, fullName: old.full_name };
  if (old.kind === "staff" && old.staff_role) {
    return invite({ ...person, kind: "staff", role: old.staff_role, jobTitle: old.job_title });
  }
  if (!old.organisation_id) return { error: gone };
  return invite({
    ...person,
    kind: "client",
    organisationId: old.organisation_id,
    organisation: old.client_organisations?.name ?? "your company",
    canApprove: old.can_approve,
  });
}

export async function cancelInvitation(id: string): Promise<string | undefined> {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("revoke_invitation", { p_id: id });
  return refusal(error) ?? (data === true ? undefined : gone);
}
