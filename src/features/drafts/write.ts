import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { concernsAbout, refuseDraft } from "@/lib/ai/checks";
import { buildBrief } from "@/lib/ai/brief";
import { generate, type Meter } from "@/lib/ai/generate";
import { draftSystem, draftUser, reviewSystem, reviewUser } from "@/lib/ai/prompts";
import { aiProvider } from "@/lib/ai/provider";
import { draftSchema, reviewSchema, type Brief, type Draft } from "@/lib/ai/schemas";
import { AiError } from "@/lib/ai/types";
import { env } from "@/lib/env";
import { JobError } from "@/lib/jobs/error";
import { redact, WITHHELD } from "@/lib/redact";
import { createAdminClient } from "@/lib/supabase/admin";

const payloadSchema = z.object({ run: z.uuid() });

const runSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  note: z.string().nullable(),
  status: z.string(),
  projects: z.object({
    type: z.string(),
    organisation_id: z.string(),
    client_organisations: z.object({ industry: z.string().nullable() }),
  }),
});
type Run = z.infer<typeof runSchema>;

const activitySchema = z.object({ kind: z.string(), title: z.string(), happened_at: z.string() });
const milestoneSchema = z.object({ name: z.string(), status: z.string(), completion: z.number() });
const updateSchema = z.object({ title: z.string(), summary: z.string(), published_at: z.string() });

type Db = ReturnType<typeof createAdminClient>;

/** Stops the job for good, because trying again would change nothing. */
class Stop extends Error {}

const MONTH_MS = 30 * 24 * 60 * 60_000;

/** The same code for a client every time, which does not say who they are. */
const tenant = (organisation: string) =>
  createHash("sha256").update(`bruz-ai:${organisation}`).digest("hex").slice(0, 32);

async function must<T>(
  query: PromiseLike<{ data: T; error: { code: string } | null }>,
  what: string,
): Promise<T> {
  const { data, error } = await query;
  if (error) throw new JobError(`${what} ${error.code}`);
  return data;
}

/** Only what the client may already see, plus the activity and note the draft is about. */
async function gather(db: Db, run: Run): Promise<Brief> {
  const project = run.project_id;
  const updates = z
    .array(updateSchema)
    .parse(
      await must(
        db
          .from("progress_updates")
          .select("title, summary, published_at")
          .eq("project_id", project)
          .is("withdrawn_at", null)
          .order("published_at", { ascending: false })
          .limit(3),
        "read updates",
      ),
    );
  const since = updates[0]?.published_at ?? new Date(Date.now() - MONTH_MS).toISOString();
  const [activity, milestones] = await Promise.all([
    must(
      db
        .from("github_activity")
        .select("kind, title, happened_at, github_events!inner(processed_at)")
        .eq("project_id", project)
        .gt("github_events.processed_at", since)
        .order("happened_at", { ascending: false })
        .limit(40),
      "read activity",
    ),
    must(
      db
        .from("milestones")
        .select("name, status, completion")
        .eq("project_id", project)
        .eq("client_visible", true)
        .order("position"),
      "read milestones",
    ),
  ]);
  return buildBrief({
    projectType: run.projects.type,
    industry: run.projects.client_organisations.industry,
    note: run.note,
    activity: z.array(activitySchema).parse(activity),
    milestones: z.array(milestoneSchema).parse(milestones),
    updates,
  });
}

/** Keeps the accounts in the database, and refuses a call that may not be made. */
function meterFor(db: Db, run: Run): Meter {
  const limits = env();
  return {
    async start(purpose, model, mostUsd) {
      // It may have been switched off since the last call.
      if (!(await must(db.rpc("ai_allowed", { p_project: run.project_id }), "check"))) {
        throw new AiError("AI drafts are switched off for this project", false);
      }
      const data: unknown = await must(
        db.rpc("start_ai_call", {
          p_run: run.id,
          p_purpose: purpose,
          p_model: model,
          p_reserve: mostUsd,
          p_daily: limits.AI_DAILY_BUDGET_USD,
          p_concurrent: limits.AI_MAX_CONCURRENT_REQUESTS,
        }),
        "reserve",
      );
      const row = z.array(z.object({ id: z.uuid().nullable(), refused: z.string().nullable() }));
      const { id, refused } = row.length(1).parse(data)[0]!;
      if (refused === "budget") throw new AiError("today’s AI budget is used up", false);
      if (!id) throw new AiError("the AI is busy with other drafts", true);
      return id;
    },
    async finish(id, { cost, input, output, error }) {
      await must(
        db
          .from("ai_calls")
          .update({
            cost_usd: cost,
            input_tokens: input,
            output_tokens: output,
            error: error?.slice(0, 200),
            finished_at: new Date().toISOString(),
          })
          .eq("id", id),
        "record",
      );
    },
  };
}

async function draftFor(db: Db, run: Run) {
  const provider = aiProvider();
  if (!provider) throw new Stop("AI is not set up");
  if (!(await must(db.rpc("ai_allowed", { p_project: run.project_id }), "check"))) {
    throw new Stop("AI drafts are switched off for this project");
  }

  const brief = await gather(db, run);
  if (brief.evidence.length === 0) throw new Stop("there is nothing new to report");
  const hash = createHash("sha256")
    .update(provider.model + draftUser(brief))
    .digest("hex");
  const same = await must(
    db
      .from("ai_generation_runs")
      .select("id")
      .eq("project_id", run.project_id)
      .eq("input_hash", hash)
      .eq("status", "drafted"),
    "compare",
  );
  if (same?.length) throw new Stop("nothing has changed since the last draft");
  await must(
    db.from("ai_generation_runs").update({ evidence: brief, input_hash: hash }).eq("id", run.id),
    "save evidence",
  );

  const meter = meterFor(db, run);
  const common = { tenant: tenant(run.projects.organisation_id) };
  const draft: Draft = await generate({
    provider,
    meter,
    request: {
      ...common,
      purpose: "draft",
      system: draftSystem,
      user: draftUser(brief),
      maxTokens: 2000,
    },
    schema: draftSchema,
    check: (value) => refuseDraft(value, brief),
    retries: env().AI_MAX_RETRIES,
  });

  const concerns = concernsAbout(draft, brief);
  try {
    const { problems } = await generate({
      provider,
      meter,
      request: {
        ...common,
        purpose: "review",
        system: reviewSystem,
        user: reviewUser(brief, draft),
        maxTokens: 800,
      },
      schema: reviewSchema,
      retries: 0,
    });
    concerns.push(...problems.map(redact).filter((problem) => problem !== WITHHELD));
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    // A person checks every draft anyway, so it is kept.
    concerns.push(`The automatic check did not run: ${error.message}. Check every statement.`);
  }

  const saved = await db.rpc("save_draft", {
    p_run: run.id,
    p_model: provider.model,
    p_output: draft,
    p_concerns: concerns,
  });
  if (saved.error?.code === "23505") throw new Stop("nothing has changed since the last draft");
  if (saved.error) throw new JobError(`save ${saved.error.code}`);
}

/** Writes one draft. It is only ever saved for a person to review. */
export async function writeDraft(payload: unknown) {
  const { run: id } = payloadSchema.parse(payload);
  const db = createAdminClient();
  const data = await must(
    db
      .from("ai_generation_runs")
      .select(
        "id, project_id, note, status, projects(type, organisation_id, client_organisations(industry))",
      )
      .eq("id", id)
      .maybeSingle(),
    "read run",
  );
  if (!data) return;
  const run = runSchema.parse(data);
  if (run.status !== "queued") return;

  try {
    await draftFor(db, run);
  } catch (error) {
    const final = error instanceof Stop || (error instanceof AiError && !error.again);
    if (!final && !(error instanceof AiError)) throw error;
    await must(
      db
        .from("ai_generation_runs")
        .update({
          error: error.message,
          ...(final && { status: "failed", finished_at: new Date().toISOString() }),
        })
        .eq("id", id)
        .eq("status", "queued"),
      "record",
    );
    if (final && error instanceof AiError) {
      await must(db.rpc("report_failure", { p_what: "ai.draft" }), "report");
    }
    // Back in the queue, to be tried again later.
    if (!final) throw new JobError(error.message);
  }
}
