import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { seedJobStatus } from "./content";
import { CLOSED_STATUSES } from "./role-status";
import type { Job } from "./types";

export type JobRow = typeof jobs.$inferSelect;
export type JobInsert = typeof jobs.$inferInsert;

const today = () => new Date().toISOString().slice(0, 10);

export function rowToJob(r: JobRow): Job {
  return {
    slug: r.slug,
    title: r.title,
    department: r.department,
    location: r.location,
    remote: r.remote,
    employmentType: r.employmentType,
    summary: r.summary,
    ...(r.description ? { description: r.description } : {}),
    responsibilities: r.responsibilities ?? [],
    requirements: r.requirements ?? [],
    niceToHave: r.niceToHave ?? [],
    offer: r.offer ?? [],
    process: r.process ?? [],
    ...(r.pay ? { pay: r.pay } : {}),
    postedAt: r.postedOn ?? (r.publishedAt ? r.publishedAt.toISOString().slice(0, 10) : today()),
    ...(r.validThrough ? { validThrough: r.validThrough } : {}),
    ...(r.sample ? { sample: true } : {}),
    ...(r.seo ? { seo: r.seo } : {}),
  };
}

export function jobToRow(j: Job, order = 0): JobInsert {
  return {
    slug: j.slug,
    title: j.title,
    department: j.department,
    location: j.location,
    remote: j.remote,
    employmentType: j.employmentType,
    summary: j.summary,
    description: j.description ?? "",
    responsibilities: j.responsibilities,
    requirements: j.requirements,
    niceToHave: j.niceToHave,
    offer: j.offer ?? [],
    process: j.process,
    pay: j.pay ?? null,
    postedOn: j.postedAt,
    validThrough: j.validThrough ?? null,
    sample: Boolean(j.sample),
    sortOrder: order,
    status: seedJobStatus(j),
    publishedAt: seedJobStatus(j) === "published" ? new Date(`${j.postedAt}T00:00:00Z`) : null,
  };
}

/** Open roles (published only), newest first. */
export async function dbListJobs(db: Db): Promise<Job[]> {
  const rows = await db.select().from(jobs).where(eq(jobs.status, "published")).orderBy(desc(jobs.postedOn));
  return rows.map(rowToJob);
}

export type ClosedJob = { job: Job; status: (typeof CLOSED_STATUSES)[number] };

/** A role that is paused, under review, filled or closed: its page stays up with a notice. */
export async function dbClosedJob(db: Db, slug: string): Promise<ClosedJob | null> {
  const [row] = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.slug, slug), inArray(jobs.status, [...CLOSED_STATUSES])))
    .limit(1);
  return row ? { job: rowToJob(row), status: row.status as ClosedJob["status"] } : null;
}
