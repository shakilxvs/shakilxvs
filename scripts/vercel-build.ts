import { spawnSync } from "node:child_process";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { env } from "@/env";
import { createAuth } from "@/lib/auth/config";
import { createNeonDb } from "@/lib/db/client";
import { MIGRATIONS_DIR } from "@/lib/db/migrate";
import { setUpDatabase, shouldSetUpDatabase } from "@/lib/db/preview-setup";
import { describeDbUrl, normalizeDbUrl } from "@/lib/db/url";

// Vercel runs `npm run vercel-build` instead of `build` (D-014).
// Preview with DATABASE_URL: migrate (Neon serverless driver, works on the -pooler URL), seed
// (insert-missing only), ensure allow-listed admins exist, then `next build`. Any failure fails
// the build. Every other environment, production included, goes straight to `next build`.
if (shouldSetUpDatabase(process.env)) {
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
    console.info(`[preview-db] migrated, seeded (${inserted}), admins ok (${report.admins.length}, ${created} new) in ${Date.now() - started} ms`);
  } catch (err) {
    console.error("[preview-db] FAILED, stopping the build:", err instanceof Error ? err.message : err);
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

const build = spawnSync("npx", ["next", "build"], { stdio: "inherit", env: process.env });
process.exit(build.status ?? 1);
