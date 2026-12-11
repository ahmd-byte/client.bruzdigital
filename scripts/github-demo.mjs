// Sends made-up GitHub activity to the LOCAL portal. Nothing is sent to GitHub.
// Usage: npm run github:demo -- owner/name
import { createHash, createHmac, randomUUID } from "node:crypto";
import { post } from "./local-portal.mjs";

const name = process.argv[2]?.toLowerCase();
if (!/^[a-z0-9-]+\/[a-z0-9._-]+$/.test(name ?? "")) {
  console.error("Usage: npm run github:demo -- owner/name");
  process.exit(1);
}
const now = new Date().toISOString();
const repository = {
  // The same made-up number each time, as GitHub would send.
  id: createHash("sha256").update(name).digest().readUInt32BE(0) + 1,
  full_name: name,
  default_branch: "main",
};
const number = 1 + (Date.now() % 1000);

async function send(event, payload) {
  const body = JSON.stringify({ ...payload, repository });
  const mac = createHmac("sha256", process.env.GITHUB_WEBHOOK_SECRET ?? "").update(body);
  const { result } = await post(
    "/api/webhooks/github",
    {
      "content-type": "application/json",
      "x-github-event": event,
      "x-github-delivery": randomUUID(),
      "x-hub-signature-256": `sha256=${mac.digest("hex")}`,
    },
    body,
  );
  console.log(`${event}: ${result}`);
  if (result === "unknown") console.log(`  Connect ${name} to a project first.`);
}

await send("push", {
  ref: "refs/heads/main",
  deleted: false,
  commits: [
    { message: "Sample: add product filters", timestamp: now, distinct: true },
    { message: "Sample: ask someone@example.test about sizes", timestamp: now, distinct: true },
  ],
});
await send("pull_request", {
  action: "closed",
  pull_request: {
    number,
    title: "Sample: basket page",
    merged: true,
    created_at: now,
    updated_at: now,
    closed_at: now,
    base: { ref: "main" },
  },
});
const jobs = await post("/api/jobs/run", {
  authorization: `Bearer ${process.env.JOB_RUNNER_SECRET}`,
});
console.log(`Jobs done: ${jobs.done}. Failed: ${jobs.failed}.`);
