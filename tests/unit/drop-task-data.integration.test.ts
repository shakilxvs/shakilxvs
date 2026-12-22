import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb } from "@/lib/db/client";
import { MIGRATIONS_DIR, migratePglite } from "@/lib/db/migrate";

/**
 * Migration `drop_task_data` (D-025): drop the XVSTask copy and the rows the import wrote into shared tables.
 * The database is migrated up to the migration before it, given an imported copy, then migrated
 * to the latest version.
 */
const TAG = "0026_drop_task_data";

const OWNER = "00000000-0000-4000-8000-0000000000a0";
const UNTOUCHED = "00000000-0000-4000-8000-0000000000a1"; // imported member, never used: deleted
const SIGNED_IN = "00000000-0000-4000-8000-0000000000a2"; // imported member who set a password: kept
const PROFILE = "00000000-0000-4000-8000-0000000000a3"; // imported member linked to a team profile: kept
const REUSED = "00000000-0000-4000-8000-0000000000a4"; // existing account matched by email: kept
const REUSED_LEGACY = "00000000-0000-4000-8000-0000000000b4";
const OWNER_LEGACY = "00000000-0000-4000-8000-0000000000b0";
const OTHER_TEAM = "00000000-0000-4000-8000-0000000000a5"; // not from XVSTask at all: kept
const PORTFOLIO = "00000000-0000-4000-8000-0000000000a6"; // imported member who made a portfolio: kept
const BUSINESS = "00000000-0000-4000-8000-0000000000c1";
const CATEGORY = "00000000-0000-4000-8000-0000000000c2";

let dir: string;
const pg = createPgliteDb();

/** A copy of the migrations folder that stops just before the given migration. */
function migrationsBefore(tag: string): string {
  dir = mkdtempSync(join(tmpdir(), "drop-task-data-"));
  cpSync(MIGRATIONS_DIR, dir, { recursive: true });
  const journalPath = join(dir, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as { entries: Array<{ tag: string }> };
  const at = journal.entries.findIndex((e) => e.tag === tag);
  expect(at).toBeGreaterThan(0);
  journal.entries = journal.entries.slice(0, at);
  writeFileSync(journalPath, JSON.stringify(journal));
  return dir;
}

const q = async <T>(sql: string) => (await pg.client.query<T>(sql)).rows;

beforeAll(async () => {
  await migrate(drizzle({ client: pg.client }), { migrationsFolder: migrationsBefore(TAG) });
  const user = (id: string, email: string) => `('${id}', '${email}', '${email}', true)`;
  await pg.client.exec(`
    INSERT INTO "auth"."user" ("id", "name", "email", "email_verified") VALUES
      ${[
        user(OWNER, "owner@example.com"),
        user(UNTOUCHED, "untouched@example.com"),
        user(SIGNED_IN, "signed-in@example.com"),
        user(PROFILE, "profile@example.com"),
        user(REUSED, "reused@example.com"),
        user(OTHER_TEAM, "other@example.com"),
        user(PORTFOLIO, "portfolio@example.com"),
      ].join(",\n      ")};
    INSERT INTO "public"."roles" ("user_id", "role") VALUES
      ('${OWNER}', 'admin'), ('${UNTOUCHED}', 'team'), ('${SIGNED_IN}', 'team'), ('${PROFILE}', 'team'),
      ('${REUSED}', 'team'), ('${OTHER_TEAM}', 'team'), ('${PORTFOLIO}', 'team');
    INSERT INTO "auth"."account" ("id", "account_id", "provider_id", "user_id") VALUES
      (gen_random_uuid(), '${SIGNED_IN}', 'credential', '${SIGNED_IN}');
    INSERT INTO "public"."people" ("handle", "name", "user_id") VALUES ('profile', 'Profile Person', '${PROFILE}');
    INSERT INTO "public"."portfolios" ("user_id", "username", "data") VALUES ('${PORTFOLIO}', 'portfolio', '{}');

    INSERT INTO "work"."legacy_user_map" ("legacy_user_id", "user_id", "legacy_username", "legacy_role") VALUES
      ('${OWNER_LEGACY}', '${OWNER}', 'owner', 'owner'),
      ('${UNTOUCHED}', '${UNTOUCHED}', 'untouched', 'member'),
      ('${SIGNED_IN}', '${SIGNED_IN}', 'signed', 'member'),
      ('${PROFILE}', '${PROFILE}', 'profile', 'member'),
      ('${PORTFOLIO}', '${PORTFOLIO}', 'portfolio', 'member'),
      ('${REUSED_LEGACY}', '${REUSED}', 'reused', 'member');
    INSERT INTO "work"."members" ("user_id") VALUES ('${UNTOUCHED}'), ('${SIGNED_IN}'), ('${PROFILE}'), ('${REUSED}'), ('${PORTFOLIO}');
    INSERT INTO "work"."businesses" ("id", "name", "created_by") VALUES ('${BUSINESS}', 'Acme', '${OWNER}');
    INSERT INTO "work"."categories" ("id", "business_id", "name") VALUES ('${CATEGORY}', '${BUSINESS}', 'Design');
    INSERT INTO "work"."tasks" ("business_id", "category_id", "title", "created_date", "created_by")
      VALUES ('${BUSINESS}', '${CATEGORY}', 'A task', '2026-12-01', '${UNTOUCHED}');

    INSERT INTO "public"."settings" ("key", "value") VALUES
      ('work.owner_notifications', '{"timezone":"Asia/Dhaka"}'), ('kept.setting', '1');
  `);
  for (const [template, logId] of [
    ["work-task-update", "00000000-0000-4000-8000-0000000000d1"],
    ["inquiry-alert", "00000000-0000-4000-8000-0000000000d2"],
  ]) {
    await pg.client.exec(`
      INSERT INTO "public"."email_log" ("id", "template", "category", "to_hash", "to_domain", "status", "idempotency_key")
        VALUES ('${logId}', '${template}', 'x', 'h', 'example.com', 'queued', 'k-${template}');
      INSERT INTO "public"."email_queue" ("log_id", "template", "to_address", "payload")
        VALUES ('${logId}', '${template}', 'a@example.com', '{"props":{}}');
    `);
  }
  await migratePglite(pg.client);
});

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe(`migration ${TAG}: drop the XVSTask copy`, () => {
  it("drops every work table, enum and the schema itself", async () => {
    expect(await q(`select 1 from pg_namespace where nspname = 'work'`)).toEqual([]);
    expect(await q(`select 1 from pg_tables where schemaname = 'work'`)).toEqual([]);
    expect(await q(`select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'work'`)).toEqual([]);
  });

  it("deletes only the member accounts the import created and nothing else uses", async () => {
    const ids = (await q<{ id: string }>(`select "id" from "auth"."user" order by "id"`)).map((r) => r.id);
    expect(ids).toEqual([OWNER, SIGNED_IN, PROFILE, REUSED, OTHER_TEAM, PORTFOLIO]);
    const roles = await q<{ user_id: string; role: string }>(`select "user_id", "role"::text from "public"."roles" order by "user_id"`);
    expect(roles).toEqual([
      { user_id: OWNER, role: "admin" },
      { user_id: SIGNED_IN, role: "team" },
      { user_id: PROFILE, role: "team" },
      { user_id: REUSED, role: "team" },
      { user_id: OTHER_TEAM, role: "team" },
      { user_id: PORTFOLIO, role: "team" },
    ]);
    expect(await q(`select "user_id" from "public"."people" where "handle" = 'profile'`)).toEqual([{ user_id: PROFILE }]);
    expect(await q(`select "user_id" from "public"."portfolios"`)).toEqual([{ user_id: PORTFOLIO }]);
  });

  it("removes the Tasks setting and queued task emails, and keeps the rest", async () => {
    expect((await q<{ key: string }>(`select "key" from "public"."settings" where "key" in ('work.owner_notifications', 'kept.setting')`)).map((r) => r.key)).toEqual([
      "kept.setting",
    ]);
    expect((await q<{ template: string }>(`select "template" from "public"."email_queue"`)).map((r) => r.template)).toEqual(["inquiry-alert"]);
    const log = await q<{ template: string; status: string; error: string | null }>(`select "template", "status"::text, "error" from "public"."email_log" order by "template"`);
    expect(log).toEqual([
      { template: "inquiry-alert", status: "queued", error: null },
      { template: "work-task-update", status: "failed", error: "tasks_removed" },
    ]);
  });

  it("is a no-op when run again on a database without the copy", async () => {
    const sql = readFileSync(join(MIGRATIONS_DIR, `${TAG}.sql`), "utf8");
    for (const statement of sql.split("--> statement-breakpoint")) await pg.client.exec(statement);
    expect(await q(`select 1 from pg_namespace where nspname = 'work'`)).toEqual([]);
  });
});
