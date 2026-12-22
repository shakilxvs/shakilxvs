import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { getShowPlaceholders } from "@/modules/settings/queries";
import { DEPARTMENTS, JOBS } from "./content";
import { dbListJobs } from "./repo";
import type { DepartmentCount, EmploymentType, Job, RemoteType } from "./types";

type Opts = { includeSamples?: boolean };

/** Open roles: the DB (published) when it is the content source, else the seed. */
const source = () => readContent({ tag: CONTENT_TAGS.jobs, key: ["list"], db: dbListJobs, seed: () => [...JOBS] });

/** Newest first; samples only while placeholders are shown (unless overridden). */
async function visible(includeSamples?: boolean): Promise<Job[]> {
  const withSamples = includeSamples ?? (await getShowPlaceholders());
  return (await source())
    .filter((j) => withSamples || !j.sample)
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt));
}

/**
 * Read API for roles. Async so Phase 6 can switch to the `jobs` table without touching pages.
 * The sitemap calls listJobs() and skips `sample` jobs.
 */
export async function listJobs(opts: { department?: string } & Opts = {}): Promise<Job[]> {
  return (await visible(opts.includeSamples)).filter((j) => !opts.department || j.department === opts.department);
}

export async function getJob(slug: string, opts: Opts = {}): Promise<Job | null> {
  return (await visible(opts.includeSamples)).find((j) => j.slug === slug) ?? null;
}

/** Slugs with a detail page (the visible roles). */
export async function listJobSlugs(opts: Opts = {}): Promise<string[]> {
  return (await visible(opts.includeSamples)).map((j) => j.slug);
}

/** Every department with its count of visible roles (0 is kept: it shows the empty state). */
export async function listDepartments(opts: Opts = {}): Promise<DepartmentCount[]> {
  const jobs = await visible(opts.includeSamples);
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
