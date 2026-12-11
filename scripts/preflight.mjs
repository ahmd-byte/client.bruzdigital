// Checks the live portal's settings before launch. Prints names, never values, and sends nothing.
// Usage: npm run preflight -- .env.launch
import { readFileSync } from "node:fs";
import { parseEnv as parseFile } from "node:util";
import { parseEnv } from "../src/lib/env-schema.ts";

const read = (file) => parseFile(readFileSync(file, "utf8"));
const live = read(process.argv[2] ?? ".env.launch");
const problems = [];

try {
  parseEnv({ ...live, NODE_ENV: "production" });
} catch (error) {
  problems.push(
    ...error.message
      .split("\n")
      .slice(1)
      .map((line) => line.trim()),
  );
}
const must = (ok, message) => ok || problems.push(message);
must(live.APP_ENV === "production", "APP_ENV: must be production");
const host = URL.parse(live.NEXT_PUBLIC_SUPABASE_URL ?? "")?.hostname ?? "";
must(host.endsWith(".supabase.co"), "NEXT_PUBLIC_SUPABASE_URL: must be the hosted project");
must(
  (live.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "").startsWith("sb_publishable_"),
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: this is the one browsers may see, so check it",
);
must(
  (live.SUPABASE_SECRET_KEY ?? "").startsWith("sb_secret_"),
  "SUPABASE_SECRET_KEY: must start with sb_secret_",
);
for (const name of Object.keys(live)) {
  if (name.startsWith("NEXT_PUBLIC_") && /secret|sk-|re_/.test(live[name])) {
    problems.push(`${name}: looks like a secret, and browsers can see it`);
  }
}
try {
  const local = read(".env.local");
  for (const name of ["SUPABASE_SECRET_KEY", "JOB_RUNNER_SECRET", "GITHUB_WEBHOOK_SECRET"]) {
    if (live[name]) must(live[name] !== local[name], `${name}: must differ from this computer's`);
  }
} catch {
  // There is no local portal to compare with.
}

if (problems.length > 0) {
  console.error(`Not ready:\n${problems.map((problem) => `  ${problem}`).join("\n")}`);
  process.exit(1);
}
console.log("The settings are ready. Launching still needs the founder's approval.");
