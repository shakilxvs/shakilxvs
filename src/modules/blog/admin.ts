import "server-only";
import { count, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { posts, type ContentStatus } from "@/lib/db/schema";

/** Admin reads (all statuses). Public pages use ./queries instead. Newest first, undated drafts on top. */
export async function adminListPosts(db: Db, status?: ContentStatus) {
  const q = db.select().from(posts);
  return (status ? q.where(eq(posts.status, status)) : q).orderBy(sql`${posts.publishedOn} desc nulls first`, desc(posts.createdAt));
}

export async function adminGetPost(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
  return row ?? null;
}

export async function adminCountPosts(db: Db) {
  const rows = await db.select({ status: posts.status, n: count() }).from(posts).groupBy(posts.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}
