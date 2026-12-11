import { admin } from "./helpers";

/**
 * Suspends the staff accounts earlier runs left behind. Otherwise every notice for super admins
 * would go to hundreds of people who do not exist. Only made-up test addresses are touched.
 */
export default async function globalSetup() {
  const { data, error } = await admin
    .from("staff_members")
    .select("user_id, profiles!inner(email)")
    .eq("status", "active")
    .like("profiles.email", "test-%@example.test");
  if (error) throw error;
  for (const { user_id } of data) {
    // Refused for the only super admin there is, which is fine.
    await admin.from("staff_members").update({ status: "suspended" }).eq("user_id", user_id);
  }
}
