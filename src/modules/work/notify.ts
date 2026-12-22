import { and, asc, eq, gte, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { users, workActivityLog, workBusinesses, workCategories, type workTasks } from "@/lib/db/schema";
import type { SendEmailInput } from "@/modules/email/send";
import type { Viewer } from "./access";
import { PRIORITY_LABELS, STATUS_LABELS } from "./constants";
import { fmtDay } from "@/lib/format";
import { getOwnerPrefs, type OwnerPrefs } from "./settings";
import { descriptionToText, truncate } from "./text";

/**
 * Work emails. Pure builders (tested) plus senders that never throw: a mail problem must not
 * undo a saved task. Failures log the event and counts only, never addresses or task text.
 *
 * - Business emails (XVSTask parity): task added, in progress, done, delayed, to the
 *   business's notification addresses when notifications are on.
 * - Owner activity email (XVSTask parity): only for a member's change, never the owner's own.
 * - New in Work: an email to people newly assigned, and to assignees when someone comments.
 */

export type Send = (input: SendEmailInput) => Promise<unknown>;
type Business = typeof workBusinesses.$inferSelect;
type Task = typeof workTasks.$inferSelect;
export type TaskEvent = "Task added" | "In progress" | "Task done" | "Task delayed";

export const taskLink = (base: string, taskId: string) => `${base}/hub/work?task=${taskId}`;
export const ownerLink = (base: string, path = "") => `${base}/admin/work${path}`;

/** The business email for a task event, or null when the business has notifications off. */
export function businessTaskEmails(business: Business, task: Task, event: TaskEvent, base: string, categoryName?: string | null): SendEmailInput[] {
  if (!business.emailNotifications || business.archivedAt) return [];
  const description = truncate(descriptionToText(task.description), 600);
  return business.notificationEmails.map((to) => ({
    template: "work-task-update" as const,
    to,
    props: {
      businessName: business.name,
      event,
      taskTitle: task.title,
      description: [categoryName, description].filter(Boolean).join(" · ") || undefined,
      status: STATUS_LABELS[task.status],
      priority: PRIORITY_LABELS[task.priority],
      deadline: task.deadline ? fmtDay(task.deadline) : "No deadline",
      completionNote: event === "Task done" ? task.completionNote || undefined : undefined,
      url: taskLink(base, task.id),
    },
    tags: { area: "work", event: event.replace(/\s+/g, "_").toLowerCase() },
    idempotencyKey: `work-task-${task.id}-${event.replace(/\s+/g, "-").toLowerCase()}-${task.updatedAt.getTime()}`,
  }));
}

const show = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "(empty)";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (Array.isArray(v)) return v.join(", ") || "(empty)";
  const s = typeof v === "string" ? descriptionToText(v) : JSON.stringify(v);
  return truncate(s, 160);
};

const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  description: "Description",
  notes: "Private notes",
  categoryId: "Category",
  deadline: "Deadline",
  priority: "Priority",
  createdDate: "Created",
  startDate: "Start",
  businessId: "Business",
  status: "Status",
};

/** [field, before, after] rows for the owner email, from an activity `details` object. */
export function changeRows(details: Record<string, unknown>): Array<[string, string, string]> {
  const before = (details.before ?? {}) as Record<string, unknown>;
  const after = (details.after ?? {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const rows: Array<[string, string, string]> = keys.map((k) => [FIELD_LABELS[k] ?? k, k === "notes" ? "(private)" : show(before[k]), k === "notes" ? "(changed)" : show(after[k])]);
  if ("from" in details && "to" in details) rows.push(["Status", STATUS_LABELS[details.from as Task["status"]] ?? show(details.from), STATUS_LABELS[details.to as Task["status"]] ?? show(details.to)]);
  return rows.slice(0, 12);
}

/** The owner's activity email for a member's change, or null (owner acted, or the owner turned it off). */
export function ownerActivityEmail(
  prefs: OwnerPrefs,
  actor: Pick<Viewer, "isOwner" | "name">,
  activity: { id: string; title: string; details?: Record<string, unknown> },
  businessName: string | null,
  base: string,
): SendEmailInput | null {
  if (actor.isOwner || !prefs.activityEmailEnabled || !prefs.activityEmail) return null;
  return {
    template: "work-activity",
    to: prefs.activityEmail,
    props: { actorName: actor.name, title: activity.title, businessName: businessName ?? undefined, changes: changeRows(activity.details ?? {}), url: ownerLink(base, "?view=activity") },
    tags: { area: "work", event: "activity" },
    idempotencyKey: `work-activity-${activity.id}`,
  };
}

export function assignedEmails(
  people: Array<{ id: string; email: string }>,
  assigner: Pick<Viewer, "userId" | "name">,
  task: Task,
  business: Business,
  base: string,
): SendEmailInput[] {
  return people
    .filter((p) => p.id !== assigner.userId)
    .map((p) => ({
      template: "work-task-assigned" as const,
      to: p.email,
      props: { assignerName: assigner.name, taskTitle: task.title, businessName: business.name, priority: PRIORITY_LABELS[task.priority], deadline: task.deadline ? fmtDay(task.deadline) : "No deadline", url: taskLink(base, task.id) },
      tags: { area: "work", event: "assigned" },
      idempotencyKey: `work-assigned-${task.id}-${p.id}`,
    }));
}

export function commentEmails(
  people: Array<{ id: string; email: string }>,
  author: Pick<Viewer, "userId" | "name">,
  task: Task,
  business: Business,
  comment: { id: string; body: string },
  base: string,
): SendEmailInput[] {
  return people
    .filter((p) => p.id !== author.userId)
    .map((p) => ({
      template: "work-comment" as const,
      to: p.email,
      props: { authorName: author.name, taskTitle: task.title, businessName: business.name, comment: truncate(comment.body, 1200), url: taskLink(base, task.id) },
      tags: { area: "work", event: "comment" },
      idempotencyKey: `work-comment-${comment.id}-${p.id}`,
    }));
}

// ------------------------------------------------------------------ senders

async function settle(event: string, jobs: Array<Promise<unknown>>) {
  const results = await Promise.allSettled(jobs);
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed) console.error(JSON.stringify({ event, failed, total: jobs.length }));
  return failed === 0;
}

async function categoryName(db: Db, id: string | null) {
  if (!id) return null;
  const [c] = await db.select({ name: workCategories.name }).from(workCategories).where(eq(workCategories.id, id)).limit(1);
  return c?.name ?? null;
}

async function emailsFor(db: Db, ids: string[]) {
  if (!ids.length) return [];
  return db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, ids));
}

export type NotifyDeps = { db: Db; send: Send; base: string };

/** After a task event (added, in progress, done): the business's notification email, if on. */
export async function notifyTaskChange(deps: NotifyDeps, change: { task: Task; business: Business; event: TaskEvent | null }) {
  if (!change.event) return true;
  try {
    const cat = await categoryName(deps.db, change.task.categoryId);
    return settle("work.task_email_failed", businessTaskEmails(change.business, change.task, change.event, deps.base, cat).map((m) => deps.send(m)));
  } catch {
    console.error(JSON.stringify({ event: "work.task_email_failed", stage: "build" }));
    return false;
  }
}

/**
 * The owner's activity email for every history row a member's request wrote (XVSTask sent one
 * per member change). Rows are found by actor and time, so every action is covered without
 * threading ids through. Keyed by activity id, so a row is never emailed twice.
 */
export async function notifyOwnerSince(deps: NotifyDeps, actor: Viewer, since: Date) {
  if (actor.isOwner) return true;
  try {
    const prefs = await getOwnerPrefs(deps.db);
    if (!prefs.activityEmailEnabled || !prefs.activityEmail) return true;
    const rows = await deps.db
      .select({ id: workActivityLog.id, title: workActivityLog.title, details: workActivityLog.details, businessName: workBusinesses.name })
      .from(workActivityLog)
      .leftJoin(workBusinesses, eq(workBusinesses.id, workActivityLog.businessId))
      .where(and(eq(workActivityLog.actorId, actor.userId), gte(workActivityLog.createdAt, since)))
      .orderBy(asc(workActivityLog.createdAt))
      .limit(20);
    const mails = rows
      .map((r) => ownerActivityEmail(prefs, actor, { id: r.id, title: r.title, details: (r.details ?? {}) as Record<string, unknown> }, r.businessName, deps.base))
      .filter((m): m is SendEmailInput => m !== null);
    return settle("work.activity_email_failed", mails.map((m) => deps.send(m)));
  } catch {
    console.error(JSON.stringify({ event: "work.activity_email_failed", stage: "build" }));
    return false;
  }
}

export async function notifyAssigned(deps: NotifyDeps, actor: Viewer, added: string[], task: Task, business: Business) {
  try {
    const people = await emailsFor(deps.db, added);
    return settle("work.assigned_email_failed", assignedEmails(people, actor, task, business, deps.base).map((m) => deps.send(m)));
  } catch {
    console.error(JSON.stringify({ event: "work.assigned_email_failed", stage: "build" }));
    return false;
  }
}

export async function notifyComment(deps: NotifyDeps, actor: Viewer, assigneeIds: string[], task: Task, business: Business, comment: { id: string; body: string }) {
  try {
    const people = await emailsFor(deps.db, assigneeIds);
    return settle("work.comment_email_failed", commentEmails(people, actor, task, business, comment, deps.base).map((m) => deps.send(m)));
  } catch {
    console.error(JSON.stringify({ event: "work.comment_email_failed", stage: "build" }));
    return false;
  }
}
