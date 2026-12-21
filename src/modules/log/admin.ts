import "server-only";
import { count, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { logPosts, type ContentStatus } from "@/lib/db/schema";

/** Admin reads (all statuses, samples included). Public pages use ./queries instead. Newest first. */
export async function adminListLogPosts(db: Db, status?: ContentStatus) {
  const q = db.select().from(logPosts);
  return (status ? q.where(eq(logPosts.status, status)) : q).orderBy(desc(logPosts.postedAt), desc(logPosts.createdAt));
}

export async function adminGetLogPost(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(logPosts).where(eq(logPosts.id, id)).limit(1);
  return row ?? null;
}

export async function adminCountLogPosts(db: Db) {
  const rows = await db.select({ status: logPosts.status, n: count() }).from(logPosts).groupBy(logPosts.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}

/** The site's clock is Dhaka (UTC+6, no DST): `datetime-local` values are read and written in it. */
export const LOG_TZ_OFFSET_MS = 6 * 60 * 60 * 1000;

/** Date -> "yyyy-mm-ddThh:mm" in Dhaka time, for a datetime-local input. */
export function toLocalInput(d: Date): string {
  return new Date(d.getTime() + LOG_TZ_OFFSET_MS).toISOString().slice(0, 16);
}
