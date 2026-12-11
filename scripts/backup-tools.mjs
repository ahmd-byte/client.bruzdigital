// Shared by backup.mjs and restore.mjs.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { relative, resolve } from "node:path";

export const BUCKET = "deliverables";
/** Safe in SQL: these come from the database's own list of tables. */
export const TABLES = `select table_schema || '.' || table_name from information_schema.tables
  where table_schema = 'public' and table_type = 'BASE TABLE'
  union all select 'auth.users' order by 1`;

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function stop(message) {
  console.error(message);
  process.exit(1);
}

/** Reads a settings file, such as .env.backup, that names one Supabase project. */
export function readTarget(file, prefix) {
  if (!existsSync(file)) stop(`Make ${file} first. See docs/launch/backup.md.`);
  process.loadEnvFile(file);
  const get = (name) => process.env[`${prefix}_${name}`] || stop(`${file} needs ${prefix}_${name}`);
  return { db: get("DB_URL"), url: get("SUPABASE_URL"), key: get("SECRET_KEY") };
}

/** Backups hold clients' data, and this project's folder is public on GitHub. */
export function outsideProject(folder) {
  if (!folder) stop("Say which folder to use.");
  const path = resolve(folder);
  const inside = relative(resolve("."), path);
  if (!inside.startsWith("..") && !/^[a-z]:/i.test(inside)) {
    stop("Choose a folder outside this project. Backups must never reach GitHub.");
  }
  return path;
}

/** Runs SQL with the local database's copy of psql, so nothing needs installing. */
export function psql(db, sql, extra = []) {
  const run = spawnSync(
    "docker",
    [
      ...["exec", "-i", "-e", "TARGET_DB", "supabase_db_client.bruzdigital", "sh", "-c"],
      `psql "$TARGET_DB" -v ON_ERROR_STOP=1 -qAt ${extra.join(" ")}`,
    ],
    { input: sql, encoding: "utf8", env: { ...process.env, TARGET_DB: db }, maxBuffer: 2 ** 30 },
  );
  if (run.error) stop("Docker Desktop must be running.");
  // psql's messages can repeat a row, so only the first line is shown.
  if (run.status !== 0) stop(`The database refused: ${run.stderr.split("\n")[0]}`);
  return run.stdout.trim();
}

/** How many rows each table has. */
export function countRows(db) {
  const tables = psql(db, TABLES).split("\n");
  const sql = tables.map((t) => `select '${t}', count(*) from ${t}`).join(" union all ");
  return Object.fromEntries(
    psql(db, sql)
      .split("\n")
      .map((line) => line.split("|"))
      .map(([table, count]) => [table, Number(count)]),
  );
}
