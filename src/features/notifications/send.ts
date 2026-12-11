import "server-only";
import { z } from "zod";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { JobError } from "@/lib/jobs/error";
import { createAdminClient } from "@/lib/supabase/admin";
import { notificationEmail } from "./email";
import { kinds } from "./kinds";

const payloadSchema = z.object({ delivery: z.uuid() });

const detailsSchema = z.array(
  z.object({
    email: z.string(),
    full_name: z.string(),
    kind: z.enum(kinds),
    project_id: z.string().nullable(),
    project: z.string().nullable(),
    subject_id: z.string().nullable(),
  }),
);

/** Sends one email to a member of staff, if they should still get it. */
export async function sendNotification(payload: unknown) {
  const { delivery } = payloadSchema.parse(payload);
  const db = createAdminClient();
  const { data, error } = await db.rpc("prepare_email", { p_delivery: delivery });
  if (error) throw new JobError(`read email ${error.code}`);
  const [details] = detailsSchema.parse(data);
  if (!details) return;

  const message = notificationEmail({
    to: details.email,
    fullName: details.full_name,
    kind: details.kind,
    project:
      details.project_id && details.project
        ? { id: details.project_id, name: details.project }
        : null,
    subjectId: details.subject_id,
    portal: env().NEXT_PUBLIC_APP_URL,
  });
  const sent = message !== null && (await sendEmail(message, delivery));
  const recorded = await db
    .from("email_deliveries")
    .update({
      status: sent ? "sent" : "skipped",
      error: sent ? null : "email is switched off",
      finished_at: new Date().toISOString(),
    })
    .eq("id", delivery);
  if (recorded.error) throw new JobError(`record email ${recorded.error.code}`);
}
