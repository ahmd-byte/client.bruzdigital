import { createHmac, randomInt, randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { admin, invite } from "./helpers";
import { testSecrets } from "./secrets";

export const at = "2026-12-01T10:00:00Z";
export const unique = () => randomUUID().slice(0, 8);

export const newRepository = () => ({
  id: randomInt(1, 2 ** 40),
  full_name: `acme-${unique()}/shop`,
  default_branch: "main",
});
export type Repository = ReturnType<typeof newRepository>;

export const push = (repository: Repository, message: string, branch = "main") => ({
  repository,
  ref: `refs/heads/${branch}`,
  deleted: false,
  commits: [{ message, timestamp: at, distinct: true, author: { email: "someone@example.test" } }],
});

export type Options = { event?: string; delivery?: string; signature?: string };

export async function deliver(
  request: APIRequestContext,
  payload: unknown,
  { event = "push", delivery = randomUUID(), signature }: Options = {},
) {
  const data = typeof payload === "string" ? payload : JSON.stringify(payload);
  const mac = createHmac("sha256", testSecrets.webhook).update(data).digest("hex");
  const response = await request.post("/api/webhooks/github", {
    // As bytes, because Playwright rewrites text that is not valid JSON.
    data: Buffer.from(data),
    headers: {
      "content-type": "application/json",
      "x-github-event": event,
      "x-github-delivery": delivery,
      "x-hub-signature-256": signature ?? `sha256=${mac}`,
    },
  });
  return { status: response.status(), result: (await response.json()).result };
}

export const runJobs = (request: APIRequestContext, secret = testSecrets.jobs) =>
  request.post("/api/jobs/run", { headers: { authorization: `Bearer ${secret}` } });

export async function seedProject() {
  const client = await invite("client");
  const { data, error } = await admin
    .from("projects")
    .insert({
      organisation_id: client.organisationId,
      name: `Shop ${unique()}`,
      type: "Website development",
    })
    .select("id, name")
    .single();
  if (error) throw error;
  return { client, id: String(data.id), name: String(data.name) };
}

export async function connect(project: { id: string }, repository: Repository) {
  const { error } = await admin
    .from("project_repositories")
    .insert({ project_id: project.id, full_name: repository.full_name });
  if (error) throw error;
}
