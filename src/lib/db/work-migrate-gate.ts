import { isPostgresUrl } from "./url";

/**
 * Gate for the one-time XVSTask -> Work import on a Vercel build (scripts/vercel-build.ts),
 * the same pattern as the legacy Firestore import (D-023): the database URLs never leave Vercel.
 *
 *   WORK_MIGRATE_ON_BUILD=DRY-RUN       read both sides, print counts, write nothing
 *   WORK_MIGRATE_ON_BUILD=XVSTASK-WORK  apply (idempotent: a rerun inserts nothing), then verify
 *   anything else (e.g. "done")         skip
 *
 * Runs only on a deployed build (VERCEL_ENV preview or production) whose DATABASE_URL and
 * XVSTASK_DATABASE_URL are both Postgres URLs. XVSTASK_DATABASE_URL must be a Neon branch
 * (snapshot) of the old XVSTask database, never its live endpoint.
 */
export const WORK_MIGRATE_APPLY = "XVSTASK-WORK";
export const WORK_MIGRATE_DRY_RUN = "DRY-RUN";

export type WorkMigrateGate =
  | { run: false; reason: string }
  | { run: true; apply: boolean; args: string[] };

export function workMigrateGate(env: Record<string, string | undefined>): WorkMigrateGate {
  const flag = env.WORK_MIGRATE_ON_BUILD?.trim();
  if (flag !== WORK_MIGRATE_APPLY && flag !== WORK_MIGRATE_DRY_RUN) {
    return { run: false, reason: flag ? `WORK_MIGRATE_ON_BUILD is "${flag}"` : "WORK_MIGRATE_ON_BUILD unset" };
  }
  if (env.VERCEL_ENV !== "preview" && env.VERCEL_ENV !== "production") {
    return { run: false, reason: `not a deployed build (VERCEL_ENV=${env.VERCEL_ENV ?? "unset"})` };
  }
  if (!isPostgresUrl(env.DATABASE_URL)) return { run: false, reason: "DATABASE_URL is not a Postgres URL" };
  if (!isPostgresUrl(env.XVSTASK_DATABASE_URL)) return { run: false, reason: "XVSTASK_DATABASE_URL is not a Postgres URL" };

  const apply = flag === WORK_MIGRATE_APPLY;
  const args = ["tsx", "scripts/xvstask-migrate.ts"];
  if (apply) args.push("--apply");
  const owner = env.WORK_MIGRATE_OWNER_EMAIL?.trim() || env.ADMIN_EMAILS?.split(",")[0]?.trim();
  if (owner) args.push("--owner-email", owner);
  return { run: true, apply, args };
}
