import "./load-env";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { Db } from "@/lib/db/client";
import { createNeonDb, createPgliteDb } from "@/lib/db/client";
import { runMigration, summarize, type Source } from "@/modules/work/migrate";

/**
 * XVSTask -> Work data migration (docs/XVSTASK-MIGRATION.md §4). Owner-run only.
 *
 *   npm run work:migrate -- [--apply] [--owner-email you@domain] [--source pglite:<dir>] [--target pglite:<dir>]
 *
 * Source: --source pglite:<dir> (local fixture) or XVSTASK_DATABASE_URL (Postgres; ALWAYS a Neon
 *   branch of the old project, never its production endpoint). Opened read-only: every statement
 *   runs in a READ ONLY transaction with a statement timeout; only SELECTs are sent.
 * Target: --target pglite:<dir>, else DATABASE_URL (Neon), else PGLITE_DIR (the local dev database).
 * A remote source or target needs MIGRATION_CONFIRM=XVSTASK-WORK.
 * Dry-run by default: reads both sides and reports what would be inserted. --apply writes in one
 * transaction (ON CONFLICT DO NOTHING, so a rerun is a no-op), then verifies row hashes, counts and
 * aggregates. Exit code 1 on any reject or mismatch. Reports go to .migration/<runId>/ (gitignored).
 * Connection strings are never printed.
 */

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const CONFIRM = "XVSTASK-WORK";
const confirmed = process.env.MIGRATION_CONFIRM === CONFIRM;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function openSource(): Promise<{ source: Source; close: () => Promise<void>; remote: boolean }> {
  const spec = opt("--source");
  if (spec?.startsWith("pglite:")) {
    const dir = spec.slice("pglite:".length);
    if (!fs.existsSync(dir)) fail(`Source PGlite directory not found: ${dir}`);
    const pg = new PGlite(dir);
    return {
      source: { query: async <T,>(text: string) => (await pg.query(text)).rows as T[] },
      close: () => pg.close(),
      remote: false,
    };
  }
  const url = process.env.XVSTASK_DATABASE_URL;
  if (!url) fail("Set XVSTASK_DATABASE_URL (a Neon branch of the old database) or pass --source pglite:<dir>.");
  const { Client } = await import("pg");
  const client = new Client({ connectionString: url, application_name: "xvstask-migrate (read-only)" });
  await client.connect();
  await client.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
  await client.query("SET default_transaction_read_only = on");
  await client.query("SET statement_timeout = '60s'");
  return {
    source: {
      query: async <T,>(text: string) => {
        if (!/^\s*select\b/i.test(text)) throw new Error("Refusing a non-SELECT statement on the source.");
        await client.query("BEGIN READ ONLY");
        try {
          const r = await client.query(text);
          return r.rows as T[];
        } finally {
          await client.query("ROLLBACK");
        }
      },
    },
    close: () => client.end(),
    remote: true,
  };
}

async function openTarget(): Promise<{ db: Db; close: () => Promise<void>; remote: boolean; label: string }> {
  const spec = opt("--target");
  if (spec?.startsWith("pglite:")) {
    const dir = spec.slice("pglite:".length);
    const { db, client } = createPgliteDb(dir);
    return { db, close: () => client.close(), remote: false, label: `pglite:${dir}` };
  }
  if (process.env.DATABASE_URL) return { db: createNeonDb(process.env.DATABASE_URL), close: async () => {}, remote: true, label: "DATABASE_URL (remote)" };
  const dir = process.env.PGLITE_DIR || ".data/pglite";
  const { db, client } = createPgliteDb(dir);
  return { db, close: () => client.close(), remote: false, label: `pglite:${dir}` };
}

const apply = flag("--apply");
const adminEmails = (process.env.ADMIN_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);
if (!adminEmails.length) fail("ADMIN_EMAILS is empty: the XVSTask owner must map to an allow-listed admin.");

// Decide remote-ness before opening anything, so an unconfirmed run never connects.
const sourceRemote = !opt("--source")?.startsWith("pglite:");
const targetRemote = !opt("--target")?.startsWith("pglite:") && Boolean(process.env.DATABASE_URL);
if ((sourceRemote || targetRemote) && !confirmed) {
  fail(`A remote source or target needs MIGRATION_CONFIRM=${CONFIRM}. Use Neon branches only (docs/XVSTASK-MIGRATION.md §4).`);
}
const src = await openSource();
const tgt = await openTarget();

console.info(`XVSTask migration: ${apply ? "APPLY" : "dry run"} -> ${tgt.label}`);
let ok = false;
try {
  const report = await runMigration({ source: src.source, target: tgt.db, apply, adminEmails, ownerEmail: opt("--owner-email") });
  const dir = path.join(".migration", report.runId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "report.json"), JSON.stringify(report, null, 2));
  const text = summarize(report);
  fs.writeFileSync(path.join(dir, "report.md"), `${text}\n`);
  console.info(text);
  console.info(`\nReport: ${dir}/report.json`);
  ok = report.ok;
} finally {
  await src.close();
  await tgt.close();
}
process.exit(ok ? 0 : 1);
