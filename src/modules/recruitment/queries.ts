import { showPlaceholders } from "@/lib/flags";
import { DEPARTMENTS, JOBS } from "./content";
import type { DepartmentCount, EmploymentType, Job, RemoteType } from "./types";

type Opts = { includeSamples?: boolean };

/** Newest first; samples only while placeholders are shown. */
const visible = (includeSamples = showPlaceholders) =>
  [...JOBS].filter((j) => includeSamples || !j.sample).sort((a, b) => b.postedAt.localeCompare(a.postedAt));

/**
 * Read API for roles. Async so Phase 6 can switch to the `jobs` table without touching pages.
 * The sitemap calls listJobs() and skips `sample` jobs.
 */
export async function listJobs(opts: { department?: string } & Opts = {}): Promise<Job[]> {
  return visible(opts.includeSamples).filter((j) => !opts.department || j.department === opts.department);
}

export async function getJob(slug: string, opts: Opts = {}): Promise<Job | null> {
  return visible(opts.includeSamples).find((j) => j.slug === slug) ?? null;
}

/** Slugs with a detail page (the visible roles). */
export async function listJobSlugs(opts: Opts = {}): Promise<string[]> {
  return visible(opts.includeSamples).map((j) => j.slug);
}

/** Every department with its count of visible roles (0 is kept: it shows the empty state). */
export async function listDepartments(opts: Opts = {}): Promise<DepartmentCount[]> {
  const jobs = visible(opts.includeSamples);
  return DEPARTMENTS.map((d) => ({ ...d, count: jobs.filter((j) => j.department === d.slug).length }));
}

export function departmentName(slug: string): string {
  return DEPARTMENTS.find((d) => d.slug === slug)?.name ?? slug;
}

const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACTOR: "Contract",
  TEMPORARY: "Temporary",
  INTERN: "Internship",
};

export function employmentLabel(t: EmploymentType): string {
  return EMPLOYMENT_LABELS[t];
}

const REMOTE_LABELS: Record<RemoteType, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" };

export function remoteLabel(r: RemoteType): string {
  return REMOTE_LABELS[r];
}
