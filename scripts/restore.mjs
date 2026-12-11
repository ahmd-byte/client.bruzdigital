// Puts a backup into a NEW, EMPTY Supabase project that already has this project's migrations.
// Usage: npm run restore -- "D:\Backups\portal-2026-..."     the project named in .env.restore
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  BUCKET,
  countRows,
  outsideProject,
  psql,
  readTarget,
  sha256,
  stop,
  TABLES,
} from "./backup-tools.mjs";

const folder = outsideProject(process.argv[2]);
const target = readTarget(".env.restore", "RESTORE");
const manifest = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8"));
const data = readFileSync(join(folder, "data.sql"));
if (sha256(data) !== manifest.data) stop("This backup has changed since it was made.");
for (const [path, hash] of Object.entries(manifest.files)) {
  if (sha256(readFileSync(join(folder, "files", path))) !== hash) {
    stop("A file in this backup has changed since it was made.");
  }
}

const people = psql(
  target.db,
  "select (select count(*) from auth.users) + (select count(*) from public.client_organisations)",
);
if (people !== "0") stop("That project already has people in it. Use a new, empty one.");
const migrations = psql(
  target.db,
  "select version from supabase_migrations.schema_migrations order by 1",
).split("\n");
if (migrations.join() !== manifest.migrations.join()) {
  stop(`The migrations differ. Check out commit ${manifest.git} and run them first.`);
}

// Migrations add a few rows of their own, which the backup also has.
const tables = psql(target.db, TABLES)
  .split("\n")
  .filter((table) => table.startsWith("public."));
psql(target.db, `set session_replication_role = replica; truncate ${tables.join(", ")};\n${data}`, [
  "--single-transaction",
  "-o",
  "/dev/null",
]);

const bucket = createClient(target.url, target.key, {
  auth: { persistSession: false },
}).storage.from(BUCKET);
const types = Object.fromEntries(
  psql(target.db, "select path || '|' || type from public.attachments")
    .split("\n")
    .map((line) => line.split("|")),
);
for (const path of Object.keys(manifest.files)) {
  const bytes = readFileSync(join(folder, "files", path));
  const { error } = await bucket.upload(path, bytes, { contentType: types[path], upsert: true });
  if (error) stop(`A file could not be put back: ${path}`);
}

const now = countRows(target.db);
const wrong = Object.entries(manifest.counts).filter(([table, count]) => now[table] !== count);
for (const [table, count] of wrong)
  console.error(`${table}: ${count} expected, ${now[table]} found`);
if (wrong.length > 0)
  stop("Some rows differ. If the portal was in use during the backup, that may be why.");
console.log(`Restored. Every table matches, with ${Object.keys(manifest.files).length} files.`);
