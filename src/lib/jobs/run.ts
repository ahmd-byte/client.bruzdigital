import "server-only";
import { z } from "zod";
import { processGithubEvent } from "@/features/github/process";
import { createAdminClient } from "@/lib/supabase/admin";
import { JobError } from "./error";

const BATCH = 10;
const LEASE_SECONDS = 120;
/** Stop starting work well before a host would cut the request off. */
const TIME_LIMIT_MS = 25_000;

const handlers: Record<string, (payload: unknown) => Promise<void>> = {
  "github.process": processGithubEvent,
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
