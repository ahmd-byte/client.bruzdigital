import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken } from "@/lib/tokens";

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

type Result = { ok: true; email: string } | { ok: false; reason: "invalid" | "weak-password" };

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
  return { ok: true, email };
}
