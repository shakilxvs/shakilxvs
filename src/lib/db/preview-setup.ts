import type { Db } from "@/lib/db/client";
import { grantAdmin } from "@/lib/auth/admin";
import type { Auth } from "@/lib/auth/config";
import { siteSettings } from "@/lib/db/schema";
import { seedContent, type SeedReport } from "@/modules/content/seed";
import { isPostgresUrl } from "./url";

/**
 * Whether a build may set up the database (D-014): only Vercel **preview** builds that have a
 * DATABASE_URL. Production, local and CI builds never migrate; production migrates by hand at launch.
 */
export function shouldSetUpDatabase(env: Record<string, string | undefined>): boolean {
  if (env.VERCEL_ENV !== "preview") return false;
  return isPostgresUrl(env.DATABASE_URL);
}

/**
 * Migrate, seed and make sure every allow-listed admin exists.
 * The seed (sample content) runs only on a fresh database, one with no site settings yet. On a
 * database already in use it is skipped, so sample rows the owner deleted stay deleted: an
 * insert-missing seed on every build put them back after each deploy.
 * New admins get no password: they set one through the reset link (/forgot-password).
 * Every step is idempotent, so it runs on every build. Throws on any failure.
 */
export async function setUpDatabase(opts: {
  db: Db;
  auth: Auth;
  migrate: () => Promise<void>;
  adminEmails: readonly string[];
}): Promise<{ seed: SeedReport; admins: { email: string; created: boolean }[] }> {
  await opts.migrate();
  const [existing] = await opts.db.select({ id: siteSettings.id }).from(siteSettings).limit(1);
  const seed: SeedReport = existing ? {} : await seedContent(opts.db);
  const admins = [];
  for (const email of opts.adminEmails) {
    const r = await grantAdmin({ auth: opts.auth, db: opts.db, adminEmails: opts.adminEmails, email, passwordless: true });
    admins.push({ email, created: r.created });
  }
  return { seed, admins };
}
