import { asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { isRetiredProject } from "./retired";
import type { Project, ProjectImage } from "./types";

export type ProjectRow = typeof projects.$inferSelect;
export type ProjectInsert = typeof projects.$inferInsert;

const EMPTY_IMAGE: ProjectImage = { path: "", alt: "", width: 1600, height: 1000 };

export function rowToProject(r: ProjectRow): Project {
  return {
    slug: r.slug,
    title: r.title,
    client: r.client,
    practice: r.practice,
    industry: r.industry,
    summary: r.summary,
    body: r.body,
    stack: r.stack ?? [],
    tags: r.tags ?? [],
    image: r.image ?? EMPTY_IMAGE,
    liveUrl: r.liveUrl,
    role: r.role,
    challenges: r.challenges,
    solutions: r.solutions,
    gallery: r.gallery ?? [],
    repoUrl: r.repoUrl,
    projectState: r.projectState,
    relatedServices: r.relatedServices ?? [],
    featured: r.featured,
    studioTag: r.studioTag,
    showStudioTag: r.showStudioTag,
    order: r.sortOrder,
    ...(r.needsReview ? { draft: true } : {}),
    ...(r.seo ? { seo: r.seo } : {}),
  };
}

/** Seed row for a project. Retired legacy entries are seeded archived, so a fresh database never lists them. */
export function projectToRow(p: Project): ProjectInsert {
  const archived = isRetiredProject(p);
  return {
    slug: p.slug,
    title: p.title,
    client: p.client,
    practice: p.practice,
    industry: p.industry,
    summary: p.summary,
    body: p.body,
    stack: p.stack,
    tags: p.tags,
    image: p.image,
    liveUrl: p.liveUrl,
    role: p.role,
    challenges: p.challenges,
    solutions: p.solutions,
    gallery: p.gallery,
    repoUrl: p.repoUrl,
    projectState: p.projectState,
    relatedServices: p.relatedServices,
    featured: p.featured,
    studioTag: p.studioTag,
    showStudioTag: p.showStudioTag,
    needsReview: Boolean(p.draft),
    sortOrder: p.order,
    status: archived ? "archived" : "published",
    publishedAt: archived ? null : new Date(),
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
