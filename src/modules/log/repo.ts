import { desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { logPosts } from "@/lib/db/schema";
import type { LogPost } from "./types";

export type LogRow = typeof logPosts.$inferSelect;
export type LogInsert = typeof logPosts.$inferInsert;

export function rowToLogPost(r: LogRow): LogPost {
  return {
    id: r.slug,
    type: r.type,
    title: r.title,
    caption: r.caption,
    postedAt: r.postedAt.toISOString(),
    ...(r.place ? { place: r.place } : {}),
    ...(r.media ? { media: r.media } : {}),
    ...(r.src ? { src: r.src } : {}),
    ...(r.duration ? { duration: r.duration } : {}),
    tags: r.tags ?? [],
    ...(r.featured ? { featured: true } : {}),
    ...(r.sample ? { sample: true } : {}),
  };
}

export function logPostToRow(p: LogPost): LogInsert {
  return {
    slug: p.id,
    type: p.type,
    title: p.title,
    caption: p.caption,
    postedAt: new Date(p.postedAt),
    place: p.place ?? null,
    media: p.media ?? null,
    src: p.src ?? null,
    duration: p.duration ?? null,
    tags: p.tags,
    featured: Boolean(p.featured),
    sample: Boolean(p.sample),
    status: "published",
    publishedAt: new Date(p.postedAt),
  };
}

/** Published LogBook posts (samples included; the query layer filters them), newest first. */
export async function dbListLogPosts(db: Db): Promise<LogPost[]> {
  const rows = await db.select().from(logPosts).where(eq(logPosts.status, "published")).orderBy(desc(logPosts.postedAt));
  return rows.map(rowToLogPost);
}
