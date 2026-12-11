import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { runJobs } from "@/lib/jobs/run";

export const maxDuration = 300;

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Called by the scheduler, or locally by `npm run jobs`. */
export async function POST(request: Request) {
  const { JOB_RUNNER_SECRET: secret } = env();
  if (!secret) return Response.json({ result: "not configured" }, { status: 503 });
  const given = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
    return Response.json({ result: "not allowed" }, { status: 401 });
  }
  try {
    return Response.json(await runJobs());
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Jobs failed");
    return Response.json({ result: "failed" }, { status: 500 });
  }
}
