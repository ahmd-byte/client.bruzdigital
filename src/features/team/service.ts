import "server-only";
import { z } from "zod";
import { getClaims, requireSuperAdmin } from "@/features/auth/session";
import { refusal } from "@/lib/db-error";
import { createClient } from "@/lib/supabase/server";

const staffSchema = z.object({
  user_id: z.string(),
  role: z.enum(["super_admin", "staff"]),
  job_title: z.string().nullable(),
  status: z.enum(["active", "suspended"]),
  profiles: z.object({ full_name: z.string(), email: z.string() }),
});
export type StaffMember = z.infer<typeof staffSchema>;

export async function listStaff() {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staff_members")
    .select("user_id, role, job_title, status, profiles(full_name, email)")
    .order("created_at");
  if (error) throw new Error(`Could not load team: ${error.code}`);
  return z.array(staffSchema).parse(data);
}

/** Nobody changes their own role or status, so an admin cannot lock themselves out by accident. */
export async function updateStaff(
  userId: string,
  changes: {
    role?: "super_admin" | "staff";
    job_title?: string | null;
    status?: "active" | "suspended";
  },
) {
  await requireSuperAdmin();
  if ((await getClaims())?.sub === userId) return "You can’t change your own access.";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staff_members")
    .update(changes)
    .eq("user_id", userId)
    .select("user_id");
  return refusal(error) ?? (data?.length ? undefined : "That person no longer exists.");
}
