import { and, asc, count, desc, eq, gte, isNull, lt, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { auditLog, users } from "@/lib/db/schema";

/** Rows per page in /admin/audit. */
export const AUDIT_PAGE_SIZE = 50;
/** Most rows one CSV export holds. */
export const AUDIT_EXPORT_MAX = 10_000;

export type AuditFilters = {
  /** A user id, or "system" for rows with no actor. */
  actor?: string;
  action?: string;
  entity?: string;
  /** YYYY-MM-DD, inclusive, in UTC. */
  from?: string;
  to?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TOKEN = /^[a-z0-9_.:-]{1,80}$/i;

/** Keeps only well-formed filter values from a query string. */
export function parseAuditFilters(sp: Record<string, string | string[] | undefined>): AuditFilters {
  const one = (k: string) => {
    const v = sp[k];
    return typeof v === "string" ? v.trim() : "";
  };
  const f: AuditFilters = {};
  const actor = one("actor");
  if (actor === "system" || UUID.test(actor)) f.actor = actor;
  if (TOKEN.test(one("action"))) f.action = one("action");
  if (TOKEN.test(one("entity"))) f.entity = one("entity");
  for (const k of ["from", "to"] as const) {
    const v = one(k);
    if (DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))) f[k] = v;
  }
  return f;
}

/** The same filters as a query string (for pagination and the export link). */
export function auditQuery(f: AuditFilters, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, ...extra })) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
}

function where(f: AuditFilters): SQL | undefined {
  const w: (SQL | undefined)[] = [];
  if (f.actor === "system") w.push(isNull(auditLog.actorId));
  else if (f.actor) w.push(eq(auditLog.actorId, f.actor));
  if (f.action) w.push(eq(auditLog.action, f.action));
  if (f.entity) w.push(eq(auditLog.entity, f.entity));
  if (f.from) w.push(gte(auditLog.createdAt, new Date(`${f.from}T00:00:00Z`)));
  if (f.to) w.push(lt(auditLog.createdAt, new Date(Date.parse(`${f.to}T00:00:00Z`) + 86_400_000)));
  return w.length ? and(...w) : undefined;
}

const columns = {
  id: auditLog.id,
  createdAt: auditLog.createdAt,
  actorId: auditLog.actorId,
  actorEmail: users.email,
  actorName: users.name,
  action: auditLog.action,
  entity: auditLog.entity,
  entityId: auditLog.entityId,
  diff: auditLog.diff,
  ip: auditLog.ip,
};

/** One page, newest first, with the total for the pager. */
export async function listAudit(db: Db, f: AuditFilters, page: number) {
  const p = Math.max(1, Math.floor(page) || 1);
  const [rows, [total]] = await Promise.all([
    db
      .select(columns)
      .from(auditLog)
      .leftJoin(users, eq(users.id, auditLog.actorId))
      .where(where(f))
      .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
      .limit(AUDIT_PAGE_SIZE)
      .offset((p - 1) * AUDIT_PAGE_SIZE),
    db.select({ n: count() }).from(auditLog).where(where(f)),
  ]);
  const n = Number(total?.n ?? 0);
  return { rows, total: n, page: p, pages: Math.max(1, Math.ceil(n / AUDIT_PAGE_SIZE)) };
}

/** Rows for a CSV export, newest first, capped at AUDIT_EXPORT_MAX. */
export async function exportAudit(db: Db, f: AuditFilters) {
  return db
    .select(columns)
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .where(where(f))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(AUDIT_EXPORT_MAX);
}

/** Values for the filter selects: every action, entity and actor that appears. */
export async function auditFilterOptions(db: Db) {
  const [actions, entities, actors] = await Promise.all([
    db.selectDistinct({ v: auditLog.action }).from(auditLog).orderBy(asc(auditLog.action)),
    db
      .selectDistinct({ v: auditLog.entity })
      .from(auditLog)
      .where(sql`${auditLog.entity} is not null`)
      .orderBy(asc(auditLog.entity)),
    db
      .selectDistinct({ id: users.id, email: users.email })
      .from(auditLog)
      .innerJoin(users, eq(users.id, auditLog.actorId))
      .orderBy(asc(users.email)),
  ]);
  return { actions: actions.map((r) => r.v), entities: entities.map((r) => r.v ?? "").filter(Boolean), actors };
}

/** A CSV cell: quoted, and a leading = + - @ (or tab/CR) neutralised so a spreadsheet won't run it. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : typeof v === "string" ? v : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function auditCsv(rows: Awaited<ReturnType<typeof exportAudit>>): string {
  const head = ["time_utc", "actor_email", "actor_id", "action", "entity", "entity_id", "ip", "details"];
  const lines = rows.map((r) => [r.createdAt, r.actorEmail ?? (r.actorId ? "" : "system"), r.actorId, r.action, r.entity, r.entityId, r.ip, r.diff].map(csvCell).join(","));
  return [head.join(","), ...lines].join("\r\n") + "\r\n";
}
