import { and, asc, count, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import {
  users,
  workActivityLog,
  workBusinesses,
  workBusinessMembers,
  workCategories,
  workMembers,
  workTaskAssignees,
  workTaskAttachments,
  workTaskComments,
  workTasks,
} from "@/lib/db/schema";
import { canSeeBusiness, permissionFor, type Viewer } from "./access";
import { assignableUsers } from "./service";

/**
 * Reads for the Work screens, always filtered by what the viewer may see. The data is small
 * (a few businesses, hundreds of tasks), so one workspace load feeds the overview, the lists
 * and the calendar, like XVSTask's /api/bootstrap.
 */

export type WsBusiness = typeof workBusinesses.$inferSelect & { access: "owner" | "write" | "read" };
export type WsCategory = typeof workCategories.$inferSelect;
export type WsTask = {
  id: string;
  businessId: string;
  categoryId: string | null;
  title: string;
  status: (typeof workTasks.$inferSelect)["status"];
  priority: (typeof workTasks.$inferSelect)["priority"];
  deadline: string | null;
  startDate: string | null;
  createdDate: string;
  createdAt: string;
  updatedAt: string;
  assignees: string[];
  attachments: number;
  comments: number;
  descriptionPreview: string;
};

export type Workspace = {
  businesses: WsBusiness[];
  categories: WsCategory[];
  tasks: WsTask[];
  people: Map<string, { id: string; name: string; email: string }>;
};

export async function loadWorkspace(db: Db, viewer: Viewer, opts: { includeArchived?: boolean } = {}): Promise<Workspace> {
  const all = await db.select().from(workBusinesses).orderBy(asc(workBusinesses.position), asc(workBusinesses.name));
  const businesses = all
    .filter((b) => canSeeBusiness(viewer, b) && (opts.includeArchived || !b.archivedAt))
    .map((b) => ({ ...b, access: permissionFor(viewer, b)! }));
  const ids = businesses.filter((b) => !b.archivedAt).map((b) => b.id);
  if (!ids.length) return { businesses, categories: [], tasks: [], people: new Map() };

  const [categories, rows, assignees, attachments, comments] = await Promise.all([
    db.select().from(workCategories).where(inArray(workCategories.businessId, ids)).orderBy(asc(workCategories.position), asc(workCategories.name)),
    db
      .select({
        id: workTasks.id,
        businessId: workTasks.businessId,
        categoryId: workTasks.categoryId,
        title: workTasks.title,
        status: workTasks.status,
        priority: workTasks.priority,
        deadline: workTasks.deadline,
        startDate: workTasks.startDate,
        createdDate: workTasks.createdDate,
        createdAt: workTasks.createdAt,
        updatedAt: workTasks.updatedAt,
        // Plain-text preview for cards; full HTML is loaded with the task.
        preview: sql<string>`left(regexp_replace(${workTasks.description}, '<[^>]*>', ' ', 'g'), 240)`,
      })
      .from(workTasks)
      .where(inArray(workTasks.businessId, ids)),
    db
      .select({ taskId: workTaskAssignees.taskId, userId: workTaskAssignees.userId })
      .from(workTaskAssignees)
      .innerJoin(workTasks, eq(workTasks.id, workTaskAssignees.taskId))
      .where(inArray(workTasks.businessId, ids)),
    db
      .select({ taskId: workTaskAttachments.taskId, n: count() })
      .from(workTaskAttachments)
      .innerJoin(workTasks, eq(workTasks.id, workTaskAttachments.taskId))
      .where(inArray(workTasks.businessId, ids))
      .groupBy(workTaskAttachments.taskId),
    db
      .select({ taskId: workTaskComments.taskId, n: count() })
      .from(workTaskComments)
      .innerJoin(workTasks, eq(workTasks.id, workTaskComments.taskId))
      .where(and(inArray(workTasks.businessId, ids), isNull(workTaskComments.deletedAt)))
      .groupBy(workTaskComments.taskId),
  ]);
  const byTask = new Map<string, string[]>();
  for (const r of assignees) byTask.set(r.taskId, [...(byTask.get(r.taskId) ?? []), r.userId]);
  const att = new Map(attachments.map((r) => [r.taskId, Number(r.n)]));
  const com = new Map(comments.map((r) => [r.taskId, Number(r.n)]));
  const personIds = [...new Set(assignees.map((r) => r.userId))];
  const people = new Map(
    personIds.length
      ? (await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.id, personIds))).map((u) => [u.id, u])
      : [],
  );
  const tasks: WsTask[] = rows.map((t) => ({
    id: t.id,
    businessId: t.businessId,
    categoryId: t.categoryId,
    title: t.title,
    status: t.status,
    priority: t.priority,
    deadline: t.deadline,
    startDate: t.startDate,
    createdDate: t.createdDate,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    assignees: byTask.get(t.id) ?? [],
    attachments: att.get(t.id) ?? 0,
    comments: com.get(t.id) ?? 0,
    descriptionPreview: decodeBasic(t.preview ?? "").replace(/\s+/g, " ").trim(),
  }));
  return { businesses, categories, tasks, people };
}

const decodeBasic = (s: string) => s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

export type TaskDetail = NonNullable<Awaited<ReturnType<typeof getTaskDetail>>>;

/** One task with everything the detail panel shows, or null when hidden/missing. */
export async function getTaskDetail(db: Db, viewer: Viewer, taskId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(taskId)) return null;
  const [task] = await db.select().from(workTasks).where(eq(workTasks.id, taskId)).limit(1);
  if (!task) return null;
  const [business] = await db.select().from(workBusinesses).where(eq(workBusinesses.id, task.businessId)).limit(1);
  if (!business || !canSeeBusiness(viewer, business)) return null;
  const [attachments, comments, assigneeRows, history, assignable, categories] = await Promise.all([
    db.select().from(workTaskAttachments).where(eq(workTaskAttachments.taskId, taskId)).orderBy(asc(workTaskAttachments.createdAt)),
    db.select().from(workTaskComments).where(eq(workTaskComments.taskId, taskId)).orderBy(asc(workTaskComments.createdAt)),
    db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(workTaskAssignees)
      .innerJoin(users, eq(users.id, workTaskAssignees.userId))
      .where(eq(workTaskAssignees.taskId, taskId)),
    db
      .select()
      .from(workActivityLog)
      .where(or(eq(workActivityLog.entityId, taskId), sql`${workActivityLog.details}->>'taskId' = ${taskId}`))
      .orderBy(desc(workActivityLog.createdAt))
      .limit(30),
    assignableUsers(db, business.id),
    db.select().from(workCategories).where(eq(workCategories.businessId, business.id)).orderBy(asc(workCategories.position)),
  ]);
  return {
    task,
    business: { ...business, access: permissionFor(viewer, business)! },
    attachments,
    comments,
    assignees: assigneeRows,
    history,
    assignable,
    categories,
    // Private notes: only people who can write (as in XVSTask, read-only members don't see them).
    showNotes: permissionFor(viewer, business) !== "read",
  };
}

export type ActivityCursor = { at: string; id: string } | null;

export function parseCursor(raw: string | undefined): ActivityCursor {
  if (!raw) return null;
  const [at, id] = raw.split("|");
  if (!at || !id || Number.isNaN(Date.parse(at)) || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  return { at, id };
}

/** Owner activity feed, newest first, keyset-paged by (created_at, id). */
export async function listActivity(db: Db, opts: { before?: ActivityCursor; limit?: number; businessId?: string } = {}) {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 100);
  const where = [] as ReturnType<typeof eq>[];
  if (opts.before) {
    where.push(
      or(
        lt(workActivityLog.createdAt, new Date(opts.before.at)),
        and(eq(workActivityLog.createdAt, new Date(opts.before.at)), lt(workActivityLog.id, opts.before.id)),
      )!,
    );
  }
  if (opts.businessId) where.push(eq(workActivityLog.businessId, opts.businessId));
  const rows = await db
    .select({
      id: workActivityLog.id,
      actorDisplayName: workActivityLog.actorDisplayName,
      actorUsername: workActivityLog.actorUsername,
      eventType: workActivityLog.eventType,
      title: workActivityLog.title,
      businessId: workActivityLog.businessId,
      businessName: workBusinesses.name,
      details: workActivityLog.details,
      createdAt: workActivityLog.createdAt,
    })
    .from(workActivityLog)
    .leftJoin(workBusinesses, eq(workBusinesses.id, workActivityLog.businessId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(workActivityLog.createdAt), desc(workActivityLog.id))
    .limit(limit + 1);
  const more = rows.length > limit;
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return { events: page, next: more && last ? `${last.createdAt.toISOString()}|${last.id}` : null };
}

/** Owner's team-access screen: every Work member with their per-business permissions. */
export async function listMembers(db: Db) {
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, active: workMembers.active, legacyUsername: workMembers.legacyUsername, createdAt: workMembers.createdAt })
    .from(workMembers)
    .innerJoin(users, eq(users.id, workMembers.userId))
    .orderBy(asc(users.name));
  const access = rows.length
    ? await db.select().from(workBusinessMembers).where(inArray(workBusinessMembers.userId, rows.map((r) => r.id)))
    : [];
  return rows.map((r) => ({ ...r, access: Object.fromEntries(access.filter((x) => x.userId === r.id).map((x) => [x.businessId, x.permission])) as Record<string, "read" | "write"> }));
}

/** The viewer's open assigned tasks for the hub dashboard: soonest deadline first, visible businesses only. */
export async function myOpenTasks(db: Db, viewer: Viewer, limit = 6) {
  const rows = await db
    .select({
      id: workTasks.id,
      title: workTasks.title,
      status: workTasks.status,
      priority: workTasks.priority,
      deadline: workTasks.deadline,
      business: { id: workBusinesses.id, name: workBusinesses.name, createdBy: workBusinesses.createdBy, archivedAt: workBusinesses.archivedAt },
    })
    .from(workTaskAssignees)
    .innerJoin(workTasks, eq(workTasks.id, workTaskAssignees.taskId))
    .innerJoin(workBusinesses, eq(workBusinesses.id, workTasks.businessId))
    .where(and(eq(workTaskAssignees.userId, viewer.userId), sql`${workTasks.status} <> 'done'`, isNull(workBusinesses.archivedAt)))
    .orderBy(sql`${workTasks.deadline} asc nulls last`, asc(workTasks.title));
  return rows.filter((r) => canSeeBusiness(viewer, r.business)).slice(0, limit);
}
