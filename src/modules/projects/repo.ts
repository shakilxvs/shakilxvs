import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import type { Project, ProjectImage } from "./types";

export type ProjectRow = typeof projects.$inferSelect;
export type ProjectInsert = typeof projects.$inferInsert;

const EMPTY_IMAGE: ProjectImage = { path: "", alt: "", width: 1600, height: 1000 };

/** Case-study body: markdown paragraphs, separated by blank lines. */
export function bodyToParagraphs(md: string): string[] {
  return md
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}

export function rowToProject(r: ProjectRow): Project {
  return {
    slug: r.slug,
    title: r.title,
    client: r.client,
    practice: r.practice,
    industry: r.industry,
    summary: r.summary,
    body: bodyToParagraphs(r.body),
    stack: r.stack ?? [],
    tags: r.tags ?? [],
    image: r.image ?? EMPTY_IMAGE,
    liveUrl: r.liveUrl,
    featured: r.featured,
    order: r.sortOrder,
    ...(r.needsReview ? { draft: true } : {}),
    ...(r.seo ? { seo: r.seo } : {}),
  };
}

export function projectToRow(p: Project): ProjectInsert {
  return {
    slug: p.slug,
    title: p.title,
    client: p.client,
    practice: p.practice,
    industry: p.industry,
    summary: p.summary,
    body: p.body.join("\n\n"),
    stack: p.stack,
    tags: p.tags,
    image: p.image,
    liveUrl: p.liveUrl,
    featured: p.featured,
    needsReview: Boolean(p.draft),
    sortOrder: p.order,
    status: "published",
    publishedAt: new Date(),
  };
}

export async function dbListProjects(db: Db): Promise<Project[]> {
  const rows = await db
    .select()
    .from(projects)
    .where(eq(projects.status, "published"))
    .orderBy(asc(projects.sortOrder), asc(projects.title));
  return rows.map(rowToProject);
}

export async function dbGetProject(db: Db, slug: string): Promise<Project | null> {
  const [row] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.slug, slug), eq(projects.status, "published")))
    .limit(1);
  return row ? rowToProject(row) : null;
}
