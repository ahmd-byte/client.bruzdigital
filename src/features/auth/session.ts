import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { accessSchema, landingPath, type Access } from "./access";

export const getClaims = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims ?? null;
});

export const getAccess = cache(async (): Promise<Access> => {
  if (!(await getClaims())) return { kind: "anonymous" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_access");
  if (error) throw new Error(`Could not load access: ${error.code}`);
  return accessSchema.parse(data);
});

/** Call in every admin page and action; a layout alone does not protect them. */
export async function requireStaff() {
  const access = await getAccess();
  if (access.kind !== "staff" || !access.active || !access.mfa) redirect(landingPath(access));
  return access;
}

/** Call in every page and action for running the company: clients, team, audit. */
export async function requireSuperAdmin() {
  const access = await requireStaff();
  if (access.role !== "super_admin") redirect("/admin");
  return access;
}

/** Call in every client page and action. */
export async function requireClient() {
  const access = await getAccess();
  if (access.kind !== "client" || !access.active) redirect(landingPath(access));
  return access;
}

export async function getAuthenticator() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new Error(`Could not load sign-in methods: ${error.code}`);
  const apps = data.all.filter((factor) => factor.factor_type === "totp");
  return {
    verified: apps.find((factor) => factor.status === "verified"),
    unverified: apps.filter((factor) => factor.status !== "verified"),
  };
}
