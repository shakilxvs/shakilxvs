import { describe, expect, it } from "vitest";
import { workMigrateGate } from "@/lib/db/work-migrate-gate";

const PG = "postgresql://u:p@ep-x-pooler.neon.tech/db?sslmode=require";
const SRC = "postgresql://u:p@ep-y.neon.tech/neondb?sslmode=require";
const base = { VERCEL_ENV: "production", DATABASE_URL: PG, XVSTASK_DATABASE_URL: SRC, ADMIN_EMAILS: "owner@x.test, two@x.test" };

describe("workMigrateGate", () => {
  it("applies with XVSTASK-WORK and maps the owner to the first admin", () => {
    const g = workMigrateGate({ ...base, WORK_MIGRATE_ON_BUILD: "XVSTASK-WORK" });
    expect(g).toEqual({ run: true, apply: true, args: ["tsx", "scripts/xvstask-migrate.ts", "--apply", "--owner-email", "owner@x.test"] });
  });

  it("dry-runs with DRY-RUN (no --apply)", () => {
    const g = workMigrateGate({ ...base, VERCEL_ENV: "preview", WORK_MIGRATE_ON_BUILD: "DRY-RUN" });
    expect(g.run && g.apply).toBe(false);
    expect(g.run && g.args).toEqual(["tsx", "scripts/xvstask-migrate.ts", "--owner-email", "owner@x.test"]);
  });

  it("prefers WORK_MIGRATE_OWNER_EMAIL", () => {
    const g = workMigrateGate({ ...base, WORK_MIGRATE_ON_BUILD: "DRY-RUN", WORK_MIGRATE_OWNER_EMAIL: "me@x.test" });
    expect(g.run && g.args.slice(-2)).toEqual(["--owner-email", "me@x.test"]);
  });

  it.each([undefined, "", "done", "xvstask-work", "dry-run", "LEGACY-IMPORT", "1"])("skips for flag %s", (flag) => {
    expect(workMigrateGate({ ...base, WORK_MIGRATE_ON_BUILD: flag }).run).toBe(false);
  });

  it.each([undefined, "development"])("skips off Vercel deployments (VERCEL_ENV=%s)", (VERCEL_ENV) => {
    expect(workMigrateGate({ ...base, VERCEL_ENV, WORK_MIGRATE_ON_BUILD: "XVSTASK-WORK" }).run).toBe(false);
  });

  it("skips without a usable XVSTASK_DATABASE_URL or DATABASE_URL", () => {
    for (const patch of [{ XVSTASK_DATABASE_URL: undefined }, { XVSTASK_DATABASE_URL: "placeholder" }, { DATABASE_URL: undefined }, { DATABASE_URL: "x" }]) {
      expect(workMigrateGate({ ...base, ...patch, WORK_MIGRATE_ON_BUILD: "XVSTASK-WORK" }).run).toBe(false);
    }
  });

  it("never puts a connection string in its reason", () => {
    const g = workMigrateGate({ ...base, VERCEL_ENV: "development", WORK_MIGRATE_ON_BUILD: "XVSTASK-WORK" });
    expect(g.run ? "" : g.reason).not.toContain("postgresql://");
  });
});
