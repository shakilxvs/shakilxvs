import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, users } from "@/lib/db/schema";
import { AUDIT_PAGE_SIZE, auditCsv, auditFilterOptions, auditQuery, csvCell, exportAudit, listAudit, parseAuditFilters } from "@/modules/audit/queries";

// /admin/audit queries on in-memory Postgres (PGlite).
let db: Db;
let ownerId: string;

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  const [u] = await db.insert(users).values({ email: "owner@example.com", name: "Owner", emailVerified: true }).returning();
  ownerId = u.id;
  const rows = Array.from({ length: AUDIT_PAGE_SIZE + 5 }, (_, i) => ({
    actorId: ownerId,
    action: i % 2 ? "client.update" : "invoice.issue",
    entity: i % 2 ? "client" : "invoice",
    entityId: `e${i}`,
    diff: { i },
    createdAt: new Date(Date.UTC(2026, 11, 1 + (i % 20), 12)),
  }));
  await db.insert(auditLog).values(rows);
  await db.insert(auditLog).values({ actorId: null, action: "auth.sign_in_failed", entity: "user", entityId: "-", diff: { note: "=HYPERLINK(\"x\")" }, createdAt: new Date(Date.UTC(2026, 11, 21, 3)) });
});

describe("audit log viewer", () => {
  it("keeps only well-formed filters", () => {
    expect(parseAuditFilters({ actor: "nope", action: "client.update", entity: "x y", from: "2026-12-01", to: "2026-13-45", page: "2" })).toEqual({
      action: "client.update",
      from: "2026-12-01",
    });
    expect(parseAuditFilters({ actor: "system" })).toEqual({ actor: "system" });
    expect(auditQuery({ action: "a.b" }, { page: "2" })).toBe("?action=a.b&page=2");
  });

  it("pages newest first with a total", async () => {
    const p1 = await listAudit(db, {}, 1);
    expect(p1.total).toBe(AUDIT_PAGE_SIZE + 6);
    expect(p1.pages).toBe(2);
    expect(p1.rows).toHaveLength(AUDIT_PAGE_SIZE);
    expect(p1.rows[0].action).toBe("auth.sign_in_failed");
    const p2 = await listAudit(db, {}, 2);
    expect(p2.rows).toHaveLength(6);
    expect((await listAudit(db, {}, -3)).page).toBe(1);
  });

  it("filters by actor, action, entity and an inclusive date range", async () => {
    expect((await listAudit(db, { actor: "system" }, 1)).total).toBe(1);
    expect((await listAudit(db, { actor: ownerId }, 1)).total).toBe(AUDIT_PAGE_SIZE + 5);
    const updates = await listAudit(db, { action: "client.update", entity: "client" }, 1);
    expect(updates.rows.every((r) => r.action === "client.update")).toBe(true);
    const day = await listAudit(db, { from: "2026-12-01", to: "2026-12-01" }, 1);
    expect(day.total).toBeGreaterThan(0);
    expect(day.rows.every((r) => r.createdAt.toISOString().startsWith("2026-12-01"))).toBe(true);
    const opts = await auditFilterOptions(db);
    expect(opts.actions).toContain("invoice.issue");
    expect(opts.actors.map((a) => a.email)).toEqual(["owner@example.com"]);
  });

  it("exports CSV that a spreadsheet won't run as a formula", async () => {
    expect(csvCell("=1+1")).toBe(`"'=1+1"`);
    expect(csvCell('a "b"')).toBe(`"a ""b"""`);
    const csv = auditCsv(await exportAudit(db, { actor: "system" }));
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("time_utc,actor_email,actor_id,action,entity,entity_id,ip,details");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"system"');
    expect(lines[1]).toContain("auth.sign_in_failed");
  });
});
