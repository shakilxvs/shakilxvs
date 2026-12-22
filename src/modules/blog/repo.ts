import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { blocksToMarkdown, markdownToBlocks, readingMinutes } from "@/lib/markdown";
import type { Post } from "./types";

export type PostRow = typeof posts.$inferSelect;
export type PostInsert = typeof posts.$inferInsert;

const today = () => new Date().toISOString().slice(0, 10);

export function rowToPost(r: PostRow): Post {
  return {
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    practice: r.practice,
    tags: r.tags ?? [],
    publishedAt: r.publishedOn ?? (r.publishedAt ? r.publishedAt.toISOString().slice(0, 10) : today()),
    ...(r.revisedOn ? { updatedAt: r.revisedOn } : {}),
    readMinutes: r.readMinutes > 0 ? r.readMinutes : readingMinutes(r.body),
    cover: r.cover ?? null,
    author: r.author,
    blocks: markdownToBlocks(r.body),
    ...(r.seo ? { seo: r.seo } : {}),
  };
}

export function postToRow(p: Post): PostInsert {
  return {
    slug: p.slug,
    title: p.title,
    excerpt: p.excerpt,
    practice: p.practice,
    tags: p.tags,
    body: blocksToMarkdown(p.blocks),
    cover: p.cover,
    author: p.author,
    readMinutes: p.readMinutes,
    publishedOn: p.publishedAt,
    revisedOn: p.updatedAt ?? null,
    status: "published",
    publishedAt: new Date(`${p.publishedAt}T00:00:00Z`),
  };
}

/** Published posts, newest first. */
export async function dbListPosts(db: Db): Promise<Post[]> {
  const rows = await db
    .select()
    .from(posts)
    .where(eq(posts.status, "published"))
    .orderBy(desc(posts.publishedOn), desc(posts.createdAt));
  return rows.map(rowToPost);
}

export async function dbGetPost(db: Db, slug: string): Promise<Post | null> {
  const [row] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.slug, slug), eq(posts.status, "published")))
    .limit(1);
  return row ? rowToPost(row) : null;
}
