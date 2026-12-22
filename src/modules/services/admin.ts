import "server-only";
import { asc, count, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { services, type ContentStatus } from "@/lib/db/schema";

/** Admin reads (all statuses). Public pages use ./queries instead. */
export async function adminListServices(db: Db, status?: ContentStatus) {
  const q = db.select().from(services);
  return (status ? q.where(eq(services.status, status)) : q).orderBy(asc(services.sortOrder), asc(services.name));
}

export async function adminGetService(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(services).where(eq(services.id, id)).limit(1);
  return row ?? null;
}

export async function adminCountServices(db: Db) {
  const rows = await db.select({ status: services.status, n: count() }).from(services).groupBy(services.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}
