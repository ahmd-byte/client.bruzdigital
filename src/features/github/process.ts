import "server-only";
import { z } from "zod";
import { itemSchema } from "@/lib/github/events";
import { JobError } from "@/lib/jobs/error";
import { redact } from "@/lib/redact";
import { createAdminClient } from "@/lib/supabase/admin";

const payloadSchema = z.object({ event: z.uuid() });

/** Turns one stored event into activity that staff can read. */
export async function processGithubEvent(payload: unknown) {
  const { event } = payloadSchema.parse(payload);
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("github_events")
    .select("items, processed_at")
    .eq("id", event)
    .maybeSingle();
  if (error) throw new JobError(`read ${error.code}`);
  // Already done, or removed since.
  if (!data || data.processed_at) return;

  const items = z.array(itemSchema).parse(data.items);
  const saved = await supabase.rpc("save_github_activity", {
    p_event: event,
    p_items: items.map((item) => ({
      ...item,
      title: redact(item.title).slice(0, 200),
      branch: item.branch && redact(item.branch),
    })),
  });
  if (saved.error) throw new JobError(`save ${saved.error.code}`);
}
