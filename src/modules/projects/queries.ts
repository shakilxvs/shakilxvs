import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { PUBLIC_SEED_PROJECTS } from "./content";
import { dbListProjects } from "./repo";
import type { Project } from "./types";

/** Published projects in display order: the DB when it is the content source, else the seed. */
const sorted = () =>
  readContent({
    tag: CONTENT_TAGS.projects,
    key: ["list"],
    db: dbListProjects,
    seed: () => [...PUBLIC_SEED_PROJECTS].sort((a, b) => a.order - b.order),
  });

/**
 * Read API for projects (case studies). Async so Phase 5 can switch to the CMS/DB
 * without changing any page.
 */
export async function listProjects(filter: { practice?: string; industry?: string } = {}): Promise<Project[]> {
  return (await sorted()).filter(
    (p) => (!filter.practice || p.practice === filter.practice) && (!filter.industry || p.industry === filter.industry),
  );
}

export async function listFeaturedProjects(limit = 3): Promise<Project[]> {
  return (await sorted())
    .filter((p) => p.featured)
    .slice(0, limit);
}

export async function getProject(slug: string): Promise<Project | null> {
  return (await sorted()).find((p) => p.slug === slug) ?? null;
}

export async function listProjectSlugs(): Promise<string[]> {
  return (await sorted()).map((p) => p.slug);
}

/** Next and previous projects in display order, for case-study navigation. */
export async function getAdjacentProjects(slug: string): Promise<{ prev: Project | null; next: Project | null }> {
  const all = await sorted();
  const i = all.findIndex((p) => p.slug === slug);
  if (i < 0) return { prev: null, next: null };
  return { prev: all[i - 1] ?? null, next: all[i + 1] ?? all[0] ?? null };
}

/** Distinct industries with counts, for the Work filter. */
export async function listIndustries(): Promise<{ name: string; count: number }[]> {
  const counts = new Map<string, number>();
  for (const p of await sorted()) counts.set(p.industry, (counts.get(p.industry) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}
