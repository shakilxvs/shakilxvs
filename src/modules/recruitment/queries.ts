import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { getShowSamples } from "@/modules/settings/queries";
import { isStringKey, t } from "@/modules/site/strings";
import { DEPARTMENTS, JOBS, seedJobStatus } from "./content";
import { dbClosedJob, dbListJobs } from "./repo";
import { deadlinePassed, type RoleNotice } from "./role-status";
import type { DepartmentCount, EmploymentType, Job, RemoteType } from "./types";

type Opts = { includeSamples?: boolean };

/** Open roles: the DB (published) when it is the content source, else the seed roles that start published (none: samples are drafts). */
const source = () =>
  readContent({ tag: CONTENT_TAGS.jobs, key: ["list"], db: dbListJobs, seed: () => JOBS.filter((j) => seedJobStatus(j) === "published") });

/** Newest first; samples only while sample content is on (unless overridden). */
async function visible(includeSamples?: boolean): Promise<Job[]> {
  const withSamples = includeSamples ?? (await getShowSamples());
  return (await source())
    .filter((j) => withSamples || !j.sample)
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt));
}

/**
 * Read API for roles. Async so Phase 6 can switch to the `jobs` table without touching pages.
 * The sitemap calls listJobs() and skips `sample` jobs.
 */
export async function listJobs(opts: { department?: string } & Opts = {}): Promise<Job[]> {
  return (await visible(opts.includeSamples)).filter((j) => takingApplications(j) && (!opts.department || j.department === opts.department));
}

/** Past its deadline a role leaves the list; its page stays, with a notice. Checked per request, outside the cache. */
const takingApplications = (j: Job) => !deadlinePassed(j.validThrough);

export async function getJob(slug: string, opts: Opts = {}): Promise<Job | null> {
  return (await visible(opts.includeSamples)).find((j) => j.slug === slug) ?? null;
}

/**
 * What /careers/<slug> shows: an open role (notice null), or one that is not taking applications
 * (paused, under review, filled, closed, or past its deadline) with the notice to show instead of
 * Apply. Null for anything else (draft, archived, unknown, or a hidden sample): a 404.
 */
export async function getRolePage(slug: string, opts: Opts = {}): Promise<{ job: Job; notice: RoleNotice | null } | null> {
  const job = await getJob(slug, opts);
  if (job) return { job, notice: deadlinePassed(job.validThrough) ? { status: "deadline", date: job.validThrough } : null };
  const closed = await readContent({ tag: CONTENT_TAGS.jobs, key: ["closed", slug], db: (db) => dbClosedJob(db, slug), seed: () => null });
  if (!closed) return null;
  const withSamples = opts.includeSamples ?? (await getShowSamples());
  return closed.job.sample && !withSamples ? null : { job: closed.job, notice: { status: closed.status } };
}

/** Slugs with a detail page (the visible roles). */
export async function listJobSlugs(opts: Opts = {}): Promise<string[]> {
  return (await visible(opts.includeSamples)).map((j) => j.slug);
}

/** Every department with its count of visible roles (0 is kept: it shows the empty state). */
export async function listDepartments(opts: Opts = {}): Promise<DepartmentCount[]> {
  const jobs = (await visible(opts.includeSamples)).filter(takingApplications);
  return DEPARTMENTS.map((d) => ({ ...d, count: jobs.filter((j) => j.department === d.slug).length }));
}

/**
 * Visitor-facing words take the resolved strings (`s`, Admin → Texts → Careers page); without
 * them these return today's names (admin screens, the assistant's index).
 */
type Copy = Partial<Record<string, string>>;
const word = (s: Copy | undefined, key: string, fallback: string) => (s && isStringKey(key) ? t(s, key) : fallback);

export function departmentName(slug: string, s?: Copy): string {
  const name = DEPARTMENTS.find((d) => d.slug === slug)?.name;
  if (!name) return slug;
  return word(s, `careers.department.${slug}`, name);
}

const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACTOR: "Contract",
  TEMPORARY: "Temporary",
  INTERN: "Internship",
};

export function employmentLabel(type: EmploymentType, s?: Copy): string {
  return word(s, `careers.employment.${type.toLowerCase()}`, EMPLOYMENT_LABELS[type]);
}

const REMOTE_LABELS: Record<RemoteType, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" };

export function remoteLabel(r: RemoteType, s?: Copy): string {
  return word(s, `careers.remote.${r}`, REMOTE_LABELS[r]);
}
