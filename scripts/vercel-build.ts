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
import { backfillContacts } from "@/modules/contacts/store";
import { ensureSampleAssets, sampleAssetsGate } from "@/modules/media/sample-upload";
import { importLegacyPaymentMethods } from "@/modules/payments/legacy-methods";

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
    // Legacy /pay methods (banks, wallets, crypto): once per database, read-only from Firestore.
    // Unreachable Firestore only warns; the next build tries again. LEGACY_PAYMENT_IMPORT=0 skips it.
    if (process.env.LEGACY_PAYMENT_IMPORT !== "0") {
      const pay = await importLegacyPaymentMethods(db);
      if (pay.status === "imported") console.info(`${tag} legacy payment methods imported (+${pay.added}, kept ${pay.kept})`);
      else if (pay.status === "unreachable") console.warn(`${tag} WARNING: legacy payment methods not imported (${pay.reason}); the next build retries`);
      else console.info(`${tag} legacy payment methods: imported before`);
    }
    // Contacts (src/modules/contacts): once per database, fill the list from the tables that
    // already hold emails. A `settings` marker records it; a failure only warns and retries next build.
    try {
      const filled = await backfillContacts(db, { adminEmails: e.ADMIN_EMAILS });
      if (filled.status === "done") console.info(`${tag} contacts backfilled (${Object.entries(filled.counts).map(([t, n]) => `${t} ${n}`).join(", ")})`);
      else console.info(`${tag} contacts: backfilled before`);
    } catch (err) {
      console.warn(`${tag} WARNING: contacts backfill failed (${err instanceof Error ? err.name : "error"}); the next build retries`);
    }
    await pool.end();
    const inserted = Object.entries(report.seed).map(([t, r]) => `${t}+${r.inserted}`).join(" ") || "skipped, database in use";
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
