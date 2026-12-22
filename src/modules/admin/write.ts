import "server-only";
import { and, eq, max, ne, type SQL } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Db } from "@/lib/db";
import { audit } from "@/modules/audit";
import type { AdminContext } from "./context";

/** Writes one audit row for an admin action (who, what, which row, what changed, from where). */
export function auditAdmin(ctx: AdminContext, action: string, entity: string, entityId: string, diff?: unknown) {
  return audit(ctx.db, { actorId: ctx.actorId, action, entity, entityId, diff, ip: ctx.ip, userAgent: ctx.userAgent });
}

/** True when another row (not `exceptId`) already uses `value` in `column`. */
export async function isTaken(db: Db, table: PgTable, column: AnyPgColumn, idColumn: AnyPgColumn, value: string, exceptId?: string) {
  const where: SQL | undefined = exceptId ? and(eq(column, value), ne(idColumn, exceptId)) : eq(column, value);
  const rows = await db.select({ id: idColumn }).from(table).where(where).limit(1);
  return rows.length > 0;
}

/** Next sort position (max + 1), so new rows go to the end. */
export async function nextSortOrder(db: Db, table: PgTable, column: AnyPgColumn): Promise<number> {
  const [row] = await db.select({ m: max(column) }).from(table);
  return (Number(row?.m ?? 0) || 0) + 1;
}

/** Only the fields that changed, for the audit diff. */
export function changes(before: Record<string, unknown> | null, after: Record<string, unknown>) {
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const [k, v] of Object.entries(after)) {
    const prev = before?.[k];
    if (JSON.stringify(prev ?? null) !== JSON.stringify(v ?? null)) diff[k] = { from: prev ?? null, to: v ?? null };
  }
  return diff;
}

/**
 * Moves a row one place up or down in manual order by swapping `sort_order` with its
 * neighbour. Returns false at either end. Rows with equal order are re-numbered first.
 */
export async function moveRow(
  db: Db,
  table: PgTable,
  cols: { id: AnyPgColumn; order: AnyPgColumn },
  id: string,
  dir: "up" | "down",
): Promise<boolean> {
  const rows = (await db
    .select({ id: cols.id, order: cols.order })
    .from(table)
    .orderBy(cols.order, cols.id)) as { id: string; order: number }[];
  const i = rows.findIndex((r) => r.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= rows.length) return false;
  [rows[i], rows[j]] = [rows[j], rows[i]];
  await db.transaction(async (tx) => {
    for (const [n, r] of rows.entries()) {
      // Every CMS table names its order column `sortOrder`.
      if (r.order !== n + 1) await tx.update(table).set({ sortOrder: n + 1 } as never).where(eq(cols.id, r.id));
    }
  });
  return true;
}
