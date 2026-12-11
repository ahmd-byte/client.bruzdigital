import "server-only";
import { z } from "zod";
import { writeDraft } from "@/features/drafts/write";
import { processGithubEvent } from "@/features/github/process";
import { sendNotification } from "@/features/notifications/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { JobError } from "./error";

/** One at a time, so a slow job cannot use up the lease of the ones behind it. */
const BATCH = 1;
const LEASE_SECONDS = 300;
/** Stop starting work well before a host would cut the request off. */
const TIME_LIMIT_MS = 25_000;

const handlers: Record<string, (payload: unknown) => Promise<void>> = {
  "github.process": processGithubEvent,
  "ai.draft": writeDraft,
  "email.send": sendNotification,
};

const jobSchema = z.object({
  id: z.string(),
  kind: z.string(),
  payload: z.unknown(),
  attempts: z.number(),
});

function reason(error: unknown) {
  if (error instanceof JobError) return error.message;
  return error instanceof z.ZodError ? "unexpected data" : "unexpected error";
}

async function attempt({ kind, payload }: z.infer<typeof jobSchema>) {
  try {
    const handler = Object.hasOwn(handlers, kind) ? handlers[kind] : undefined;
    if (!handler) throw new JobError("unknown kind of job");
    await handler(payload);
    return null;
  } catch (error) {
    return reason(error);
  }
}

/** Runs whatever is due. Several may run at once; the database gives each job to only one. */
export async function runJobs() {
  const supabase = createAdminClient();
  const until = Date.now() + TIME_LIMIT_MS;
  const counts = { done: 0, failed: 0 };
  // Trouble here must not hold up the work already waiting.
  for (const due of ["queue_due_drafts", "queue_due_notices", "tidy_up"]) {
    const { error } = await supabase.rpc(due);
    if (error) console.error(`${due} failed: ${error.code}`);
  }

  while (Date.now() < until) {
    const { data, error } = await supabase.rpc("claim_jobs", {
      p_limit: BATCH,
      p_lease_seconds: LEASE_SECONDS,
    });
    if (error) throw new Error(`Could not claim jobs: ${error.code}`);
    const jobs = z.array(jobSchema).parse(data);
    if (jobs.length === 0) break;
    for (const job of jobs) {
      const failure = await attempt(job);
      const finished = await supabase.rpc("finish_job", {
        p_id: job.id,
        p_attempt: job.attempts,
        p_error: failure,
      });
      if (finished.error) throw new Error(`Could not finish a job: ${finished.error.code}`);
      if (failure === null) counts.done += 1;
      else counts.failed += 1;
    }
  }
  return counts;
}
