import "server-only";
import { asc, count, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { projects, services, type ContentStatus } from "@/lib/db/schema";
import { PRACTICES } from "@/modules/services/content";
import { PUBLIC_SEED_PROJECTS } from "./content";

/** Admin reads (all statuses). Public pages use ./queries instead. */
export async function adminListProjects(db: Db, status?: ContentStatus) {
  const q = db.select().from(projects);
  return (status ? q.where(eq(projects.status, status)) : q).orderBy(asc(projects.sortOrder), asc(projects.title));
}

export async function adminGetProject(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  return row ?? null;
}

export async function adminCountProjects(db: Db) {
  const rows = await db.select({ status: projects.status, n: count() }).from(projects).groupBy(projects.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}

export type PracticeOption = { value: string; label: string };

/**
 * Practice (service) choices for project and post editors: every service row in order, or the
 * seed catalogue while the table is empty. A saved value that no longer matches is kept.
 */
export async function adminPracticeOptions(db: Db, current?: string | null): Promise<PracticeOption[]> {
  const rows = await db
    .select({ slug: services.slug, name: services.name, status: services.status })
    .from(services)
    .orderBy(asc(services.sortOrder), asc(services.name));
  const opts: PracticeOption[] = rows.length
    ? rows.map((r) => ({ value: r.slug, label: r.status === "published" ? r.name : `${r.name} (${r.status})` }))
    : [...PRACTICES].sort((a, b) => a.order - b.order).map((p) => ({ value: p.slug, label: p.name }));
  if (current && !opts.some((o) => o.value === current)) opts.push({ value: current, label: `${current} (not a service)` });
  return opts;
}

/**
 * Project choices for the service editor's "related projects": every project row in order
 * (unpublished ones labelled), or the public seed while the table is empty.
 */
export async function adminProjectOptions(db: Db): Promise<PracticeOption[]> {
  const rows = await db
    .select({ slug: projects.slug, title: projects.title, status: projects.status })
    .from(projects)
    .orderBy(asc(projects.sortOrder), asc(projects.title));
  if (rows.length) return rows.map((r) => ({ value: r.slug, label: r.status === "published" ? r.title : `${r.title} (${r.status})` }));
  return [...PUBLIC_SEED_PROJECTS].sort((a, b) => a.order - b.order).map((p) => ({ value: p.slug, label: p.title }));
}
