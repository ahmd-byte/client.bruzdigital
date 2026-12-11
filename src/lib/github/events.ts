import { z } from "zod";

export const activityKinds = [
  "commit",
  "pr_opened",
  "pr_merged",
  "pr_closed",
  "issue_opened",
  "issue_closed",
  "release",
  "deployed",
  "deploy_failed",
] as const;

/** One line. Characters the database refuses, or that could disguise text, are dropped. */
export function tidy(text: string, max = 200) {
  const line = (text.split(/[\r\n]/, 1)[0] ?? "").replace(/\p{C}/gu, " ").trim();
  return Array.from(line).slice(0, max).join("").trim();
}

const title = z.string().transform((value) => tidy(value) || "Untitled");
const branch = z.string().transform((value) => tidy(value, 250));
const at = z.iso.datetime({ offset: true });
const number = z.number().int().positive().max(2_000_000_000);

export const itemSchema = z.object({
  kind: z.enum(activityKinds),
  title: z.string(),
  number: number.optional(),
  branch: z.string().optional(),
  at,
});
export type Item = z.infer<typeof itemSchema>;

const repositorySchema = z.object({
  repository: z.object({
    id: z.number().int().positive(),
    full_name: z.string().max(200),
    default_branch: z.string().max(250),
  }),
});

const pushSchema = z.object({
  ref: z.string(),
  deleted: z.boolean(),
  commits: z
    .array(z.object({ message: z.string(), timestamp: at, distinct: z.boolean() }))
    .max(5000),
});
const pullRequestSchema = z.object({
  action: z.string(),
  pull_request: z.object({
    number,
    title,
    merged: z.boolean().optional(),
    created_at: at,
    updated_at: at,
    closed_at: at.nullable(),
    base: z.object({ ref: branch }),
  }),
});
const issuesSchema = z.object({
  action: z.string(),
  issue: z.object({
    number,
    title,
    state_reason: z.string().nullish(),
    created_at: at,
    closed_at: at.nullable(),
  }),
});
const releaseSchema = z.object({
  action: z.string(),
  release: z.object({
    name: z.string().nullish(),
    tag_name: z.string(),
    published_at: at.nullable(),
  }),
});
const deploymentSchema = z.object({
  deployment_status: z.object({ state: z.string(), environment: title, created_at: at }),
});

type Found = { branch: string | null; items: Item[] };
const nothing: Found = { branch: null, items: [] };

/** One delivery never adds more lines than this. */
const MAX_COMMITS = 100;

const readers: Record<string, (payload: unknown) => Found> = {
  push(payload) {
    const { ref, deleted, commits } = pushSchema.parse(payload);
    const name = /^refs\/heads\/(.+)$/.exec(ref)?.[1];
    if (!name || deleted) return nothing;
    const on = tidy(name, 250);
    const items = commits
      // "Distinct" is false when the same commit already arrived on another branch.
      .filter(
        ({ distinct, message }) => distinct && !/^Merge (branch|pull request|remote)/.test(message),
      )
      .slice(-MAX_COMMITS)
      .map(({ message, timestamp }): Item => ({
        kind: "commit",
        title: tidy(message) || "Untitled",
        branch: on,
        at: timestamp,
      }));
    return { branch: on, items };
  },

  pull_request(payload) {
    const { action, pull_request: pr } = pullRequestSchema.parse(payload);
    const base = { title: pr.title, number: pr.number, branch: pr.base.ref };
    if (action === "opened" || action === "reopened") {
      const when = action === "opened" ? pr.created_at : pr.updated_at;
      return { branch: pr.base.ref, items: [{ ...base, kind: "pr_opened", at: when }] };
    }
    if (action !== "closed") return nothing;
    const kind = pr.merged ? "pr_merged" : "pr_closed";
    return { branch: pr.base.ref, items: [{ ...base, kind, at: pr.closed_at ?? pr.updated_at }] };
  },

  issues(payload) {
    const { action, issue } = issuesSchema.parse(payload);
    const base = { title: issue.title, number: issue.number };
    if (action === "opened") {
      return { branch: null, items: [{ ...base, kind: "issue_opened", at: issue.created_at }] };
    }
    // Closed as "not planned" or "duplicate" means nothing was done.
    const dropped = issue.state_reason && issue.state_reason !== "completed";
    if (action !== "closed" || dropped || !issue.closed_at) return nothing;
    return { branch: null, items: [{ ...base, kind: "issue_closed", at: issue.closed_at }] };
  },

  release(payload) {
    const { action, release } = releaseSchema.parse(payload);
    if (action !== "published" || !release.published_at) return nothing;
    const name = tidy(release.name ?? "") || tidy(release.tag_name) || "Untitled";
    return { branch: null, items: [{ kind: "release", title: name, at: release.published_at }] };
  },

  deployment_status(payload) {
    const { state, environment, created_at } = deploymentSchema.parse(payload).deployment_status;
    const kind =
      state === "success" ? "deployed" : /^(failure|error)$/.test(state) ? "deploy_failed" : null;
    return kind ? { branch: null, items: [{ kind, title: environment, at: created_at }] } : nothing;
  },
};

/**
 * Keeps only what the portal needs from a webhook: no names, emails, file lists or links.
 * Returns null for events the portal does not use. Throws if the payload is malformed.
 */
export function readEvent(event: string, payload: unknown) {
  const reader = Object.hasOwn(readers, event) ? readers[event] : undefined;
  if (!reader) return null;
  const { repository } = repositorySchema.parse(payload);
  return { repository, ...reader(payload) };
}
