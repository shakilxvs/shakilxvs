import { spawnSync } from "node:child_process";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { env } from "@/env";
import { createAuth } from "@/lib/auth/config";
import { createNeonDb } from "@/lib/db/client";
import { MIGRATIONS_DIR } from "@/lib/db/migrate";
import { setUpDatabase, shouldSetUpDatabase } from "@/lib/db/preview-setup";
import { describeDbUrl, isPostgresUrl, normalizeDbUrl } from "@/lib/db/url";
import { WORK_MIGRATE_APPLY, workMigrateGate } from "@/lib/db/work-migrate-gate";
import { ensureSampleAssets, sampleAssetsGate } from "@/modules/media/sample-upload";

// Vercel runs `npm run vercel-build` instead of `build` (D-014, D-023).
// Preview with DATABASE_URL: migrate (Neon serverless driver, works on the -pooler URL), seed
// (insert-missing only), ensure allow-listed admins exist, then `next build`. Any failure fails
// the build. Production (D-023): the same idempotent setup, so the database URL never leaves
// Vercel. Forward-only migrations, insert-missing seed. Set PROD_DB_SETUP=0 to skip it.
const production =
  process.env.VERCEL_ENV === "production" && process.env.PROD_DB_SETUP !== "0" && isPostgresUrl(process.env.DATABASE_URL);
const tag = production ? "[prod-db]" : "[preview-db]";
if (shouldSetUpDatabase(process.env) || production) {
  const url = normalizeDbUrl(process.env.DATABASE_URL)!;
  const started = Date.now();
  try {
    const pool = new Pool({ connectionString: url });
    const db = createNeonDb(url);
    const e = env();
    const auth = createAuth({
      db,
      secret: e.authSecret,
      baseURL: "http://localhost",
      adminEmails: e.ADMIN_EMAILS,
      sendEmail: async () => {},
      production: false,
    });
    const report = await setUpDatabase({
      db,
      auth,
      adminEmails: e.ADMIN_EMAILS,
      migrate: () => migrate(drizzle({ client: pool }), { migrationsFolder: MIGRATIONS_DIR }),
    });
    await pool.end();
    const inserted = Object.entries(report.seed).map(([t, r]) => `${t}+${r.inserted}`).join(" ");
    const created = report.admins.filter((a) => a.created).length;
    console.info(`${tag} migrated, seeded (${inserted}), admins ok (${report.admins.length}, ${created} new) in ${Date.now() - started} ms`);
  } catch (err) {
    console.error(`${tag} FAILED, stopping the build:`, err instanceof Error ? err.message : err);
    process.exit(1);
  }
} else if (process.env.VERCEL_ENV === "preview" && process.env.DATABASE_URL) {
  // Set but unusable (e.g. a placeholder): say why, never the value, and build on seed content.
  // A real migration or seed error above still fails the build.
  console.warn(
    `[preview-db] WARNING: skipped, DATABASE_URL is ${describeDbUrl(process.env.DATABASE_URL)}. ` +
      "Set it to postgresql://user:password@host/db?sslmode=require. Public pages use seed content until then.",
  );
} else {
  console.info(`[preview-db] skipped (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}, DATABASE_URL ${process.env.DATABASE_URL ? "set" : "unset"})`);
}

// One-time legacy Firestore import on a production build (D-023). Idempotent: re-runs insert and
// update nothing. Runs only with LEGACY_IMPORT_ON_BUILD=LEGACY-IMPORT; remove that variable afterwards.
if (production && process.env.LEGACY_IMPORT_ON_BUILD === "LEGACY-IMPORT") {
  const args = ["tsx", "scripts/legacy-import.ts", "--confirm", "--target", "env", "--rewrite-stored", "--no-probe"];
  const owner = process.env.ADMIN_EMAILS?.split(",")[0]?.trim();
  if (owner) args.push("--owner-email", owner);
  const run = spawnSync("npx", args, {
    stdio: "inherit",
    env: {
      ...process.env,
      FIREBASE_SERVICE_ACCOUNT: process.env.FIREBASE_SERVICE_ACCOUNT ?? process.env.FIREBASE_ADMIN_KEY,
      LEGACY_IMPORT_CONFIRM: "LEGACY-IMPORT",
    },
  });
  if (run.status !== 0) {
    console.error("[legacy-import] FAILED, stopping the build");
    process.exit(1);
  }
}

// One-time XVSTask -> Work import (docs/XVSTASK-MIGRATION.md §4), gated like the legacy import.
// WORK_MIGRATE_ON_BUILD=DRY-RUN prints counts; =XVSTASK-WORK applies (a rerun inserts nothing);
// anything else skips. Needs XVSTASK_DATABASE_URL (a Neon branch of the old DB, opened read-only).
// The script never prints a connection string. Any reject or mismatch fails the build.
const work = workMigrateGate(process.env);
if (!work.run) {
  console.info(`[work-migrate] skipped (${work.reason})`);
} else {
  console.info(`[work-migrate] ${work.apply ? "APPLY" : "DRY RUN"} on ${process.env.VERCEL_ENV}`);
  const run = spawnSync("npx", work.args, {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: normalizeDbUrl(process.env.DATABASE_URL), MIGRATION_CONFIRM: WORK_MIGRATE_APPLY },
  });
  for (const line of `${run.stdout ?? ""}${run.stderr ?? ""}`.split("\n")) if (line.trim()) console.info(`[work-migrate] ${line}`);
  if (run.status !== 0) {
    console.error(`[work-migrate] FAILED (exit ${run.status ?? run.signal ?? run.error?.message}), stopping the build`);
    process.exit(1);
  }
  console.info("[work-migrate] OK");
}

// Sample images (src/modules/media/samples.ts): upload any missing from Cloudinary `samples/`
// (fixed public ids, never overwritten). Safe on every build; a failure only warns.
const samples = sampleAssetsGate(process.env);
if (!samples.run) {
  console.info(`[samples] skipped (${samples.reason})`);
} else {
  const report = await ensureSampleAssets({
    cloud: process.env.CLOUDINARY_CLOUD_NAME || "shakilxvs",
    apiKey: process.env.CLOUDINARY_API_KEY!,
    apiSecret: process.env.CLOUDINARY_API_SECRET!,
  }).catch((err: unknown) => ({ present: 0, uploaded: [], failed: [{ publicId: "*", reason: err instanceof Error ? err.message : String(err) }] }));
  console.info(`[samples] uploaded ${report.uploaded.length}, existing ${report.present}`);
  for (const f of report.failed) console.warn(`[samples] WARNING: ${f.publicId} not uploaded (${f.reason}); the build continues`);
}

const build = spawnSync("npx", ["next", "build"], { stdio: "inherit", env: process.env });
process.exit(build.status ?? 1);
