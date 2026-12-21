import "server-only";
import { asc, count, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { jobs, type JOB_STATUSES } from "@/lib/db/schema";

export type JobStatus = (typeof JOB_STATUSES)[number];

/** Admin reads (all statuses). Public pages use ./queries instead. */
export async function adminListJobs(db: Db, status?: JobStatus) {
  const q = db.select().from(jobs);
  return (status ? q.where(eq(jobs.status, status)) : q).orderBy(asc(jobs.sortOrder), desc(jobs.postedOn), asc(jobs.title));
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
