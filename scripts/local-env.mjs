// Writes .env.local for the local database. Never overwrites an existing file.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

if (existsSync(".env.local")) {
  console.error(".env.local already exists; leaving it alone.");
  process.exit(1);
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
writeFileSync(".env.local", text);
console.log("Wrote .env.local for the local database.");
