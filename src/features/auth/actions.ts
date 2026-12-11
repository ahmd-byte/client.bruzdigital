"use server";

import { redirect } from "next/navigation";
import { acceptInvitation } from "@/features/invitations/service";
import { invalid, kept, type FormState } from "@/lib/forms";
import { allowAttempt, clientIp } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { recoveredRecently } from "./access";
import { acceptSchema, codeSchema, emailSchema, passwordSchema, signInSchema } from "./schemas";
import { getAccess, getAuthenticator, getClaims } from "./session";

const QUARTER_HOUR = 15 * 60;
const tooMany = "Too many attempts. Wait 15 minutes, then try again.";
const unavailable = "We couldn’t reach the sign-in service. Try again in a minute.";

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const input = signInSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);

  const allowed =
    (await allowAttempt("sign-in-ip", await clientIp(), 100, QUARTER_HOUR)) &&
    (await allowAttempt("sign-in", input.data.email, 10, QUARTER_HOUR));
  if (!allowed) return { error: tooMany, values: kept(form) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error) {
    const wrong = error.code === "invalid_credentials";
    return {
      error: wrong ? "That email and password don’t match. Check both and try again." : unavailable,
      values: kept(form),
    };
  }
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/sign-in");
}

export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  const input = emailSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);

  const allowed =
    (await allowAttempt("reset-ip", await clientIp(), 30, QUARTER_HOUR)) &&
    (await allowAttempt("reset", input.data.email, 3, QUARTER_HOUR));
  if (!allowed) return { error: tooMany, values: kept(form) };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(input.data.email);
  if (error) console.error("Password reset request failed:", error.code);
  // The same answer either way, so this page never reveals who has an account.
  return { notice: "If that email has an account, we’ve sent a link. It works for one hour." };
}

export async function confirmReset(_: FormState, form: FormData): Promise<FormState> {
  const token = form.get("token");
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    type: "recovery",
    token_hash: typeof token === "string" ? token : "",
  });
  if (error) return { error: "This link has expired or was already used. Ask for a new one." };
  redirect("/reset-password/new");
}

export async function setPassword(_: FormState, form: FormData): Promise<FormState> {
  const input = passwordSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);

  // Being signed in is not enough: the person must have just followed an emailed link.
  if (!recoveredRecently((await getClaims())?.amr)) redirect("/forgot-password");

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: input.data.password });
  if (error) {
    if (error.code === "insufficient_aal") redirect("/mfa?next=password");
    if (error.code === "same_password") {
      return { fields: { password: "Choose a password you haven’t used before." } };
    }
    if (error.code === "weak_password") {
      return { fields: { password: "Choose a stronger password." } };
    }
    return { error: unavailable };
  }
  await supabase.auth.signOut({ scope: "others" });
  redirect("/");
}

export type MfaSetupState = { error?: string; qr?: string; secret?: string };

export async function startMfa(): Promise<MfaSetupState> {
  const access = await getAccess();
  if (access.kind !== "staff" || !access.active) redirect("/");

  const supabase = await createClient();
  const { verified, unverified } = await getAuthenticator();
  if (verified) redirect("/mfa");
  for (const factor of unverified) await supabase.auth.mfa.unenroll({ factorId: factor.id });

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Bruz Digital",
  });
  if (error) return { error: unavailable };
  return { qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyMfa(_: FormState, form: FormData): Promise<FormState> {
  const claims = await getClaims();
  if (!claims) redirect("/sign-in");

  const input = codeSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  if (!(await allowAttempt("mfa", claims.sub, 10, QUARTER_HOUR))) return { error: tooMany };

  // Chosen here rather than sent by the browser.
  const { verified, unverified } = await getAuthenticator();
  const factor = verified ?? unverified[0];
  if (!factor) redirect("/mfa");

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code: input.data.code,
  });
  if (error) return { fields: { code: "That code isn’t right. Enter the newest one." } };
  redirect(form.get("next") === "password" ? "/reset-password/new" : "/");
}

export async function accept(_: FormState, form: FormData): Promise<FormState> {
  const input = acceptSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, form);
  if (!(await allowAttempt("accept-ip", await clientIp(), 50, QUARTER_HOUR))) {
    return { error: tooMany, values: kept(form) };
  }

  const result = await acceptInvitation(input.data);
  if (!result.ok) {
    if (result.reason === "weak-password") {
      return { fields: { password: "Choose a stronger password." }, values: kept(form) };
    }
    return { error: "This invitation has expired or was already used. Ask for a new one." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: result.email,
    password: input.data.password,
  });
  if (error) redirect("/sign-in");
  redirect(result.kind === "client" ? "/client/profile?welcome=1" : "/");
}
