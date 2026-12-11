import "server-only";
import { z } from "zod";
import { getClaims, requireStaff, requireSuperAdmin } from "@/features/auth/session";
import { refusal } from "@/lib/db-error";
import { emailMode } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";
import { destination, emailGroups, groupsFor, kinds, type EmailGroup } from "./kinds";

const PAGE = 30;

const rowSchema = z.object({
  id: z.string(),
  kind: z.enum(kinds),
  title: z.string(),
  detail: z.string().nullable(),
  read_at: z.string().nullable(),
  created_at: z.string(),
  projects: z.object({ name: z.string() }).nullable(),
});
export type Notification = z.infer<typeof rowSchema>;

/** Whoever is signed in sees only their own, newest first; the database makes sure. */
export async function listNotifications(before?: string) {
  const supabase = await createClient();
  let query = supabase
    .from("notifications")
    .select("id, kind, title, detail, read_at, created_at, projects(name)")
    .order("created_at", { ascending: false })
    .limit(PAGE + 1);
  if (before) query = query.lt("created_at", before);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load notifications: ${error.code}`);
  const found = z.array(rowSchema).parse(data);
  const items = found.slice(0, PAGE);
  return { items, next: found.length > PAGE ? items.at(-1)?.created_at : undefined };
}

export async function countUnread() {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  // It only decides a number in the menu, so no page should fail for it.
  if (error) console.error(`Could not count notifications: ${error.code}`);
  return count ?? 0;
}

const openSchema = z.object({
  kind: z.enum(kinds),
  project_id: z.string().nullable(),
  subject_id: z.string().nullable(),
});

/** Marks one read and says where it leads, or returns undefined if it is gone. */
export async function openNotification(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .select("kind, project_id, subject_id")
    .maybeSingle();
  if (error) throw new Error(`Could not open a notification: ${error.code}`);
  if (!data) return undefined;
  const { kind, project_id: project, subject_id: subject } = openSchema.parse(data);
  return destination(kind, { project, subject });
}

export async function markAllRead() {
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);
  if (error) throw new Error(`Could not mark notifications read: ${error.code}`);
}

const groupSchema = z.enum(Object.keys(emailGroups) as [EmailGroup, ...EmailGroup[]]);

/** The kinds of email this member of staff does not want. */
export async function getMuted() {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notification_preferences")
    .select("muted")
    .maybeSingle();
  if (error) throw new Error(`Could not load email settings: ${error.code}`);
  return z.array(groupSchema).parse(data?.muted ?? []);
}

export async function saveWanted(wanted: string[]) {
  const { role } = await requireStaff();
  const muted = groupsFor(role === "super_admin").filter((group) => !wanted.includes(group));
  const claims = await getClaims();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notification_preferences")
    .upsert({ user_id: claims?.sub, muted });
  return refusal(error);
}

/** How staff email is doing, over the last week. */
export async function getEmailHealth(now: number) {
  await requireSuperAdmin();
  const supabase = await createClient();
  const since = new Date(now - 7 * 24 * 60 * 60_000).toISOString();
  const countOf = async (status: string) => {
    const { count, error } = await supabase
      .from("email_deliveries")
      .select("id", { count: "exact", head: true })
      .eq("status", status)
      .gte("created_at", since);
    if (error) throw new Error(`Could not load email history: ${error.code}`);
    return count ?? 0;
  };
  const [sent, failed] = await Promise.all([countOf("sent"), countOf("failed")]);
  return { mode: emailMode(), sent, failed };
}
