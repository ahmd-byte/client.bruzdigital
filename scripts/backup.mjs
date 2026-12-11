// Copies the portal's data and files to a folder outside this project.
// Usage: npm run backup -- "D:\Backups"           the live portal, named in .env.backup
//        npm run backup -- "D:\Backups" --local   the database on this computer
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  BUCKET,
  countRows,
  outsideProject,
  psql,
  readTarget,
  sha256,
  stop,
} from "./backup-tools.mjs";

const args = process.argv.slice(2);
const local = args.includes("--local");
const parent = outsideProject(args.find((arg) => !arg.startsWith("--")));
let target;
if (local) {
  process.loadEnvFile(".env.local");
  target = {
    db: "postgresql://postgres:postgres@127.0.0.1:5432/postgres",
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    key: process.env.SUPABASE_SECRET_KEY,
  };
  if (new URL(target.url).hostname !== "127.0.0.1") stop(".env.local is not a local database.");
} else target = readTarget(".env.backup", "BACKUP");

const folder = join(parent, `portal-${new Date().toISOString().replace(/[:.]/g, "-")}`);
mkdirSync(folder, { recursive: true });

const counts = countRows(target.db);
// Signed-in sessions are left out: people sign in again, and the backup holds no live keys.
const skip = ["sessions", "refresh_tokens", "mfa_amr_claims", "mfa_challenges", "one_time_tokens"];
const dump = spawnSync(
  process.execPath,
  [
    "node_modules/supabase/dist/supabase.js",
    ...["db", "dump", "--data-only", "--use-copy", "--schema", "public,auth"],
    ...[...skip, "flow_state", "audit_log_entries"].flatMap((table) => ["-x", `auth.${table}`]),
    ...["-f", join(folder, "data.sql"), ...(local ? [] : [`--remote=${target.db}`])],
  ],
  {
    encoding: "utf8",
    env: { ...process.env, DO_NOT_TRACK: "1", SUPABASE_TELEMETRY_DISABLED: "1" },
  },
);
if (dump.status !== 0) stop("The database could not be copied. Check the address and password.");

const bucket = createClient(target.url, target.key, {
  auth: { persistSession: false },
}).storage.from(BUCKET);
const paths = psql(target.db, "select path from public.attachments order by 1")
  .split("\n")
  .filter(Boolean);
const files = {};
const missing = [];
for (const path of paths) {
  const place = resolve(folder, "files", path);
  if (!place.startsWith(join(folder, "files") + sep)) stop("A file has an unsafe name.");
  const { data, error } = await bucket.download(path);
  if (error) {
    missing.push(path);
    continue;
  }
  const bytes = Buffer.from(await data.arrayBuffer());
  mkdirSync(dirname(place), { recursive: true });
  writeFileSync(place, bytes);
  files[path] = sha256(bytes);
}

const git = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim();
const migrations = psql(
  target.db,
  "select version from supabase_migrations.schema_migrations order by 1",
).split("\n");
const data = sha256(readFileSync(join(folder, "data.sql")));
writeFileSync(
  join(folder, "manifest.json"),
  JSON.stringify({ made: new Date(), git, migrations, data, counts, files, missing }, null, 2),
);
console.log(`Saved to ${folder}`);
console.log(
  `${counts["public.projects"]} projects, ${counts["auth.users"]} people, ${paths.length - missing.length} files.`,
);
if (missing.length > 0) {
  console.error(`${missing.length} files are listed in the database but could not be copied.`);
  process.exit(1);
}
