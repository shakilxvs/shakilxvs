import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import {
  roles,
  settings,
  users,
  workActivityLog,
  workBusinesses,
  workBusinessMembers,
  workLegacyUserMap,
  workLegacyWhatsappLog,
  workMembers,
  workReminderRuns,
  workTaskAttachments,
  workTasks,
} from "@/lib/db/schema";
import { canonical, extract, isUuid, runMigration, stableUuid, summarize, transform, type Source } from "@/modules/work/migrate";
import { OWNER_PREFS_KEY } from "@/modules/work/settings";

// The old XVSTask schema + fictional data in one PGlite, the new platform schema in another.
const FIXTURE = fs.readFileSync(path.join(process.cwd(), "tests/fixtures/xvstask-legacy.sql"), "utf8");
const ADMINS = ["owner@example.com"];
let legacy: PGlite;
let source: Source;
let target: Db;
let ownerId: string;
const NOW = () => new Date("2026-12-22T06:00:00Z");

beforeAll(async () => {
  legacy = new PGlite();
  await legacy.exec(FIXTURE);
  source = { query: async <T,>(text: string) => (await legacy.query(text)).rows as T[] };
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  target = pg.db;
  const [owner] = await target.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  await target.insert(roles).values({ userId: owner.id, role: "admin" });
  ownerId = owner.id;
});

describe("helpers", () => {
  it("makes a stable, valid UUID for non-UUID ids", () => {
    const a = stableUuid("xvstask-activity", "42");
    expect(isUuid(a)).toBe(true);
    expect(stableUuid("xvstask-activity", "42")).toBe(a);
    expect(stableUuid("xvstask-activity", "43")).not.toBe(a);
    expect(a[14]).toBe("5");
  });

  it("canonical JSON ignores key order and hashes long text", () => {
    expect(canonical({ b: 1, a: new Date("2026-01-01T00:00:00Z") })).toBe(canonical({ a: new Date("2026-01-01T00:00:00Z"), b: 1 }));
    expect(canonical({ t: "x".repeat(300) })).toMatch(/sha256:/);
  });
});

describe("transform (pure)", () => {
  it("maps the fixture with no rejects", async () => {
    const plan = transform(await extract(source), { targetUsers: [{ id: ownerId, email: "owner@example.com", admin: true }], adminEmails: ADMINS });
    expect(plan.rejects).toEqual([]);
    // Owner -> existing admin, three members -> new accounts reusing their legacy ids.
    expect(plan.userMap.find((m) => m.legacyRole === "owner")?.userId).toBe(ownerId);
    expect(plan.newUsers.map((u) => u.id).sort()).toEqual([
      "10000000-0000-4000-8000-000000000002",
      "10000000-0000-4000-8000-000000000003",
      "10000000-0000-4000-8000-000000000004",
    ]);
    expect(plan.newUsers.find((u) => u.id?.endsWith("02"))?.email).toBe("alice@example.com");
    expect(plan.members.find((m) => m.userId.endsWith("04"))?.active).toBe(false);
    // Email list: split, lowercased, de-duplicated; the invalid entry is reported, not silently dropped.
    const acme = plan.businesses.find((b) => b.name === "Acme Store")!;
    expect(acme.notificationEmails).toEqual(["ops@example.com", "team@example.com"]);
    expect(plan.warnings.some((w) => w.includes("Acme Store") && w.includes("aren't valid"))).toBe(true);
    // archived -> archived_at (= updated_at); member-created business keeps its creator.
    expect(plan.businesses.find((b) => b.name === "Beta Shop")?.archivedAt?.toISOString()).toBe("2026-12-05T08:00:00.000Z");
    expect(plan.businesses.find((b) => b.name === "Gamma Lab")?.createdBy).toBe("10000000-0000-4000-8000-000000000002");
    // Description kept byte for byte.
    expect(plan.tasks.find((t) => t.id?.endsWith("01"))?.description).toContain("<strong>header</strong>");
    // Activity: bigserial ids -> stable UUIDs; non-UUID business id -> null; system actor kept as a snapshot.
    expect(plan.activity.every((a) => isUuid(a.id))).toBe(true);
    expect(plan.activity.find((a) => a.title.includes("Old Co"))?.businessId).toBeNull();
    expect(plan.activity.find((a) => a.actorUsername === "taskxvs-system")?.actorId).toBeNull();
    // Settings remapped; WhatsApp settings not imported.
    expect(plan.settings[0]).toMatchObject({ key: OWNER_PREFS_KEY, value: { activityEmail: "owner@example.com", timezone: "America/New_York" } });
    expect(plan.warnings.some((w) => w.includes("owner_whatsapp"))).toBe(true);
  });

  it("rejects when the owner has no admin account", async () => {
    const plan = transform(await extract(source), { targetUsers: [], adminEmails: ADMINS });
    expect(plan.rejects.some((r) => r.table === "users" && r.reason.includes("admin"))).toBe(true);
  });

  it("rejects a member using an admin email and a task with an unknown status", () => {
    const base = { users: [], businesses: [], assignments: [], categories: [], tasks: [], attachments: [], activity: [], settings: [], reminderRuns: [], whatsapp: [], missing: [] };
    const plan = transform(
      {
        ...base,
        users: [{ id: "10000000-0000-4000-8000-0000000000aa", username: "x", display_name: "X", email: "owner@example.com", role: "member" }],
        businesses: [{ id: "20000000-0000-4000-8000-0000000000aa", name: "B", position: 0, archived: false, created_at: NOW(), updated_at: NOW() }],
        tasks: [{ id: "40000000-0000-4000-8000-0000000000aa", business_id: "20000000-0000-4000-8000-0000000000aa", title: "T", status: "blocked", priority: "normal", created_date: "2026-12-01" }],
      },
      { targetUsers: [], adminEmails: ADMINS },
    );
    expect(plan.rejects.map((r) => r.table).sort()).toEqual(["tasks", "users"]);
  });
});

describe("runMigration on the fixture", () => {
  it("dry run writes nothing and reports what it would insert", async () => {
    const r = await runMigration({ source, target, apply: false, adminEmails: ADMINS, now: NOW });
    expect(r.ok).toBe(true);
    expect(r.wouldInsert).toMatchObject({ businesses: 3, tasks: 4, task_attachments: 2, activity_log: 3, users: 3 });
    expect(await target.select().from(workBusinesses)).toHaveLength(0);
  });

  it("applies, then verifies counts, row hashes and aggregates", async () => {
    const r = await runMigration({ source, target, apply: true, adminEmails: ADMINS, now: NOW, runId: "first" });
    expect(r.rejects).toEqual([]);
    expect(r.verification?.tables.filter((t) => t.missing.length || t.mismatched.length)).toEqual([]);
    expect(r.verification?.aggregates.equal).toBe(true);
    expect(r.ok).toBe(true);
    expect(r.inserted).toMatchObject({ users: 3, legacy_user_map: 4, roles: 3, members: 3, businesses: 3, categories: 4, tasks: 4, task_attachments: 2, business_members: 4, activity_log: 3, reminder_runs: 1, legacy_whatsapp_log: 2, settings: 1 });

    // Spot checks on the target.
    const [task] = await target.select().from(workTasks).where(eq(workTasks.id, "40000000-0000-4000-8000-000000000001"));
    expect(task).toMatchObject({ status: "in_progress", priority: "high", deadline: "2026-12-20", categoryId: "30000000-0000-4000-8000-000000000001" });
    expect(task.delayedNotifiedAt?.toISOString()).toBe("2026-12-21T03:00:00.000Z");
    const [att] = await target.select().from(workTaskAttachments).where(eq(workTaskAttachments.id, "50000000-0000-4000-8000-000000000001"));
    expect(att.uploadedBy).toBe("10000000-0000-4000-8000-000000000002");
    const alice = await target.select().from(users).where(eq(users.id, "10000000-0000-4000-8000-000000000002"));
    expect(alice[0]).toMatchObject({ email: "alice@example.com", emailVerified: true });
    expect(await target.select().from(roles).where(eq(roles.userId, alice[0].id))).toEqual([expect.objectContaining({ role: "team" })]);
    expect(await target.select().from(workBusinessMembers).where(eq(workBusinessMembers.userId, alice[0].id))).toHaveLength(2);
    expect((await target.select().from(workLegacyUserMap).where(eq(workLegacyUserMap.legacyRole, "owner")))[0].userId).toBe(ownerId);
    expect(await target.select().from(workMembers)).toHaveLength(3);
    expect((await target.select().from(workReminderRuns))[0].runKey).toBe("taskxvs-deadline-2026-12-18-2d");
    expect(await target.select().from(workLegacyWhatsappLog)).toHaveLength(2);
    expect((await target.select().from(settings).where(eq(settings.key, OWNER_PREFS_KEY)))[0].value).toMatchObject({ deadlineRemindersEnabled: true });
    expect(await target.select().from(workActivityLog)).toHaveLength(3);
    expect(summarize(r)).toContain("OK");
  });

  it("is idempotent: a second apply inserts nothing and still verifies", async () => {
    const r = await runMigration({ source, target, apply: true, adminEmails: ADMINS, now: NOW, runId: "second" });
    expect(r.ok).toBe(true);
    expect(Object.values(r.inserted ?? {}).reduce((a, b) => a + b, 0)).toBe(0);
    const again = await runMigration({ source, target, apply: false, adminEmails: ADMINS, now: NOW });
    expect(Object.values(again.wouldInsert ?? {}).every((n) => n === 0)).toBe(true);
  });

  it("flags a row changed on the target after import", async () => {
    await target.update(workTasks).set({ title: "Edited later" }).where(eq(workTasks.id, "40000000-0000-4000-8000-000000000003"));
    const r = await runMigration({ source, target, apply: true, adminEmails: ADMINS, now: NOW, runId: "third" });
    expect(r.ok).toBe(false);
    expect(r.verification?.tables.find((t) => t.table === "tasks")?.mismatched).toEqual(["40000000-0000-4000-8000-000000000003"]);
  });

  it("never writes to the source", async () => {
    const counts = await legacy.query<{ n: number }>("select count(*)::int as n from tasks");
    expect(counts.rows[0].n).toBe(4);
  });
});
