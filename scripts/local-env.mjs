// Writes .env.local for the local database. If the file exists, only fills in blank local secrets.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

/** Random values that only this computer uses. Anything already set is kept. */
function withSecrets(text) {
  for (const name of ["GITHUB_WEBHOOK_SECRET", "JOB_RUNNER_SECRET"]) {
    const set = new RegExp(`^${name}=(.*)$`, "m").exec(text);
    const line = `${name}=${randomBytes(32).toString("hex")}`;
    if (!set) text = `${text.trimEnd()}\n${line}\n`;
    else if (!set[1].trim()) text = text.replace(set[0], line);
  }
  return text;
}

if (existsSync(".env.local")) {
  const before = readFileSync(".env.local", "utf8");
  const after = withSecrets(before);
  if (after !== before) writeFileSync(".env.local", after);
  console.log(
    after === before ? ".env.local is complete." : "Added missing secrets to .env.local.",
  );
  process.exit(0);
}
const run = spawnSync("npx supabase status --output json", { shell: true, encoding: "utf8" });
const start = run.stdout.indexOf("{");
if (run.status !== 0 || start < 0) {
  console.error("The local database isn't running. Start it with: npm run db:start");
  process.exit(1);
}
const status = JSON.parse(run.stdout.slice(start, run.stdout.lastIndexOf("}") + 1));
const values = {
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: status.SECRET_KEY,
};
let text = readFileSync(".env.example", "utf8");
for (const [name, value] of Object.entries(values)) {
  if (!value) throw new Error(`The local database did not report ${name}`);
  text = text.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${value}`);
}
writeFileSync(".env.local", withSecrets(text));
console.log("Wrote .env.local for the local database.");
