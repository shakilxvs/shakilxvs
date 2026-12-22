import "server-only";
import { and, asc, count, desc, eq, isNotNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { applications, invites, people, type PEOPLE_STATUSES } from "@/lib/db/schema";

export type PersonStatus = (typeof PEOPLE_STATUSES)[number];

/** Admin reads (every status and visibility). Public pages use ./queries instead. */
export async function adminListPeople(db: Db, status?: PersonStatus) {
  // Retired "[Team member]" slots (placeholder = true, hidden by migration 0018) are not listed.
  const live = eq(people.placeholder, false);
  return db
    .select()
    .from(people)
    .where(status ? and(live, eq(people.status, status)) : live)
    .orderBy(asc(people.sortOrder), asc(people.name));
}

export async function adminGetPerson(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(people).where(eq(people.id, id)).limit(1);
  return row ?? null;
}

/** The application a person was hired from (application → hire → member), newest first. */
export async function adminPersonHire(db: Db, personId: string) {
  const [row] = await db
    .select({ id: applications.id, ref: applications.ref, jobTitle: applications.jobTitle, invitedAt: invites.createdAt })
    .from(invites)
    .innerJoin(applications, eq(applications.id, invites.applicationId))
    .where(eq(invites.personId, personId))
    .orderBy(desc(invites.createdAt))
    .limit(1);
  return row ?? null;
}

export async function adminCountPeople(db: Db) {
  const rows = await db
    .select({ status: people.status, n: count() })
    .from(people)
    .where(eq(people.placeholder, false))
    .groupBy(people.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}

/** Profiles a member submitted from the team hub, waiting for approval (sidebar badge). */
export async function adminCountPendingProfiles(db: Db) {
  const [row] = await db.select({ n: count() }).from(people).where(isNotNull(people.pendingAt));
  return Number(row?.n ?? 0);
}
