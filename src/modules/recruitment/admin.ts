import "server-only";
import { and, asc, count, desc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { applications, jobs, type ApplicationStage, type JOB_STATUSES } from "@/lib/db/schema";

export type JobStatus = (typeof JOB_STATUSES)[number];

/** Admin reads (all statuses). Public pages use ./queries instead. */
export async function adminListJobs(db: Db, status?: JobStatus) {
  const q = db.select().from(jobs);
  return (status ? q.where(eq(jobs.status, status)) : q).orderBy(asc(jobs.sortOrder), desc(jobs.postedOn), asc(jobs.title));
}

/** Every role with its applicant counts (total, and new ones still at Applied), newest change first. */
export async function adminListRoles(db: Db) {
  const counts = db
    .select({
      jobId: applications.jobId,
      total: count().as("total"),
      fresh: sql<number>`count(*) filter (where ${applications.stage} = 'applied')`.as("fresh"),
    })
    .from(applications)
    .where(isNull(applications.archivedAt))
    .groupBy(applications.jobId)
    .as("counts");
  const rows = await db
    .select({
      id: jobs.id,
      slug: jobs.slug,
      title: jobs.title,
      status: jobs.status,
      sample: jobs.sample,
      department: jobs.department,
      validThrough: jobs.validThrough,
      postedOn: jobs.postedOn,
      updatedAt: jobs.updatedAt,
      total: counts.total,
      fresh: counts.fresh,
    })
    .from(jobs)
    .leftJoin(counts, eq(counts.jobId, jobs.id))
    .orderBy(desc(jobs.updatedAt));
  return rows.map((r) => ({ ...r, total: Number(r.total ?? 0), fresh: Number(r.fresh ?? 0) }));
}

export async function adminGetJob(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
  return row ?? null;
}

export async function adminCountJobs(db: Db) {
  const rows = await db.select({ status: jobs.status, n: count() }).from(jobs).groupBy(jobs.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}

/** A role's applicants: counts per stage and the latest few (for the Applicants tab). */
export async function adminRoleApplicants(db: Db, jobId: string, latest = 8) {
  const live = and(eq(applications.jobId, jobId), isNull(applications.archivedAt));
  const [byStage, recent] = await Promise.all([
    db.select({ stage: applications.stage, n: count() }).from(applications).where(live).groupBy(applications.stage),
    db
      .select({ id: applications.id, ref: applications.ref, name: applications.name, stage: applications.stage, createdAt: applications.createdAt })
      .from(applications)
      .where(live)
      .orderBy(desc(applications.createdAt))
      .limit(latest),
  ]);
  return {
    stages: Object.fromEntries(byStage.map((r) => [r.stage, Number(r.n)])) as Partial<Record<ApplicationStage, number>>,
    recent,
  };
}
