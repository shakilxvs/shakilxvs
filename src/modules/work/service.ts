import { and, asc, count, eq, inArray, max, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import {
  roles,
  sessions,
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
  type MemberPermission,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/db/schema";
import { audit } from "@/modules/audit";
import {
  canCreateBusiness,
  canEditBusiness,
  canManageWorkspace,
  canRemoveComment,
  canSeeBusiness,
  canWriteBusiness,
  type BusinessRef,
  type Viewer,
} from "./access";
import {
  AttachmentError,
  checkFileClaim,
  destroyAsset,
  downloadUrl,
  fetchAsset,
  fetchHead,
  magicMatches,
  signUpload,
  taskPrefix,
  type CloudinaryCfg,
  type ResourceType,
  type SignedUpload,
} from "./attachments";
import { DEFAULT_CATEGORIES, LIMITS, STATUS_LABELS, SYSTEM_ACTOR, WORK_ZONE } from "./constants";
import { todayIn } from "./dates";
import { InputError, normalizeWebsite, parseEmailList, sanitizeDescription } from "./text";

/**
 * Every Work write. Each function takes the actor (database + viewer), loads the row's real
 * business from the database, checks access with the pure rules in access.ts, writes, and
 * records an activity row (the in-app history). Privileged owner actions also go to audit_log.
 * Functions return what changed, so the action layer can send emails after the response.
 */

export type WorkActor = { db: Db; viewer: Viewer; ip?: string | null; userAgent?: string | null };
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export class WorkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorkError";
  }
}

const pgCode = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code ?? e?.cause?.code;
};

// ---------------------------------------------------------------- viewer

/** Builds the viewer from the database. `isOwner` comes from the auth guard (admin + TOTP). */
export async function loadViewer(db: Db, user: { id: string; name: string; email: string }, isOwner: boolean): Promise<Viewer> {
  const [member] = await db.select({ active: workMembers.active }).from(workMembers).where(eq(workMembers.userId, user.id)).limit(1);
  const rows = await db
    .select({ businessId: workBusinessMembers.businessId, permission: workBusinessMembers.permission })
    .from(workBusinessMembers)
    .where(eq(workBusinessMembers.userId, user.id));
  return {
    userId: user.id,
    name: user.name || user.email.split("@")[0],
    email: user.email,
    isOwner,
    active: Boolean(member?.active),
    permissions: new Map(rows.map((r) => [r.businessId, r.permission])),
  };
}

/**
 * The subset of `userIds` who can still see `business` right now. Assignments outlive access
 * changes (access set to none, member disabled, task moved), so every email about a task goes
 * through this: nobody hears about a business they can no longer open.
 */
export async function usersWhoCanSee(db: Db, userIds: string[], business: BusinessRef, adminEmails: readonly string[]): Promise<string[]> {
  if (!userIds.length) return [];
  const people = await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.id, userIds));
  const admins = new Set(
    (await db.select({ id: roles.userId }).from(roles).where(and(inArray(roles.userId, userIds), eq(roles.role, "admin")))).map((r) => r.id),
  );
  const out: string[] = [];
  for (const u of people) {
    const owner = admins.has(u.id) && adminEmails.includes(u.email.trim().toLowerCase());
    if (canSeeBusiness(await loadViewer(db, u, owner), business)) out.push(u.id);
  }
  return out;
}

// ---------------------------------------------------------------- activity

export type ActivityEvent = {
  eventType: string;
  entityType: string;
  entityId?: string | null;
  businessId?: string | null;
  title: string;
  details?: Record<string, unknown>;
};

/** One history row for a person's action. Returns its id (the owner activity email uses it). */
export async function recordActivity(a: WorkActor, e: ActivityEvent, db: Db | Tx = a.db): Promise<string> {
  const [row] = await (db as Db)
    .insert(workActivityLog)
    .values({
      actorId: a.viewer.userId,
      actorUsername: a.viewer.email,
      actorDisplayName: a.viewer.name,
      eventType: e.eventType,
      entityType: e.entityType,
      entityId: e.entityId ?? null,
      businessId: e.businessId ?? null,
      title: e.title.slice(0, 300),
      details: e.details ?? {},
    })
    .returning({ id: workActivityLog.id });
  return row.id;
}

export async function recordSystemActivity(db: Db, e: ActivityEvent): Promise<void> {
  await db.insert(workActivityLog).values({
    actorId: null,
    actorUsername: SYSTEM_ACTOR.username,
    actorDisplayName: SYSTEM_ACTOR.displayName,
    eventType: e.eventType,
    entityType: e.entityType,
    entityId: e.entityId ?? null,
    businessId: e.businessId ?? null,
    title: e.title.slice(0, 300),
    details: e.details ?? {},
  });
}

const auditOwner = (a: WorkActor, action: string, entity: string, entityId: string, diff?: unknown) =>
  audit(a.db, { actorId: a.viewer.userId, action, entity, entityId, diff, ip: a.ip, userAgent: a.userAgent });

// ---------------------------------------------------------------- loaders

type BusinessRow = typeof workBusinesses.$inferSelect;
type TaskRow = typeof workTasks.$inferSelect;

async function business(db: Db, id: string): Promise<BusinessRow> {
  const [b] = await db.select().from(workBusinesses).where(eq(workBusinesses.id, id)).limit(1);
  if (!b) throw new WorkError("That business no longer exists.");
  return b;
}

/** A business the viewer may see, or a not-found error (never reveals hidden businesses). */
async function visibleBusiness(a: WorkActor, id: string): Promise<BusinessRow> {
  const [b] = await a.db.select().from(workBusinesses).where(eq(workBusinesses.id, id)).limit(1);
  if (!b || !canSeeBusiness(a.viewer, b)) throw new WorkError("That business no longer exists.");
  return b;
}

async function writableBusiness(a: WorkActor, id: string): Promise<BusinessRow> {
  const b = await visibleBusiness(a, id);
  if (b.archivedAt) throw new WorkError("This business is archived. Restore it before making changes.");
  if (!canWriteBusiness(a.viewer, b)) throw new WorkError("You have read-only access to this business.");
  return b;
}

/** The task and its business, after checking access on the task's real business. */
async function taskFor(a: WorkActor, taskId: string, write: boolean): Promise<{ task: TaskRow; business: BusinessRow }> {
  const [task] = await a.db.select().from(workTasks).where(eq(workTasks.id, taskId)).limit(1);
  if (!task) throw new WorkError("That task no longer exists.");
  const b = write ? await writableBusiness(a, task.businessId).catch(rethrowHidden) : await visibleBusiness(a, task.businessId).catch(rethrowHidden);
  return { task, business: b };
}

function rethrowHidden(err: unknown): never {
  if (err instanceof WorkError && err.message === "That business no longer exists.") throw new WorkError("That task no longer exists.");
  throw err;
}

function owner(a: WorkActor) {
  if (!canManageWorkspace(a.viewer)) throw new WorkError("Only the owner can do that.");
}

// ---------------------------------------------------------------- businesses

export type BusinessInput = { name: string; websiteUrl: string; notificationEmails: string; emailNotifications: boolean };

function cleanBusiness(input: BusinessInput) {
  const name = input.name.trim();
  if (name.length < 1 || name.length > LIMITS.businessName) throw new WorkError(`Business names are 1 to ${LIMITS.businessName} characters.`);
  let websiteUrl: string | null;
  try {
    websiteUrl = normalizeWebsite(input.websiteUrl);
  } catch (err) {
    if (err instanceof InputError) throw new WorkError(err.message);
    throw err;
  }
  const { emails, invalid } = parseEmailList(input.notificationEmails);
  if (invalid.length) throw new WorkError(`These notification addresses don't look right: ${invalid.slice(0, 3).join(", ")}.`);
  if (emails.length > LIMITS.notificationEmails) throw new WorkError(`Use at most ${LIMITS.notificationEmails} notification addresses.`);
  return { name, websiteUrl, notificationEmails: emails, emailNotifications: input.emailNotifications && emails.length > 0 };
}

/** Creates a business with the 32 default categories (XVSTask's seed trigger, done here). */
export async function createBusiness(a: WorkActor, input: BusinessInput): Promise<string> {
  if (!canCreateBusiness(a.viewer)) throw new WorkError("You need write access to at least one business to create one.");
  const values = cleanBusiness(input);
  try {
    return await a.db.transaction(async (tx) => {
      const [m] = await tx.select({ n: max(workBusinesses.position) }).from(workBusinesses);
      const [row] = await tx
        .insert(workBusinesses)
        .values({ ...values, position: Number(m?.n ?? 0) + 1, createdBy: a.viewer.isOwner ? null : a.viewer.userId })
        .returning({ id: workBusinesses.id });
      await tx.insert(workCategories).values(DEFAULT_CATEGORIES.map((c, i) => ({ ...c, businessId: row.id, position: i + 1 })));
      await recordActivity(a, { eventType: "business_created", entityType: "business", entityId: row.id, businessId: row.id, title: `Created business ${values.name}` }, tx);
      return row.id;
    });
  } catch (err) {
    if (pgCode(err) === "23505") throw new WorkError("A business with that name already exists.");
    throw err;
  }
}

export async function updateBusiness(a: WorkActor, id: string, input: BusinessInput): Promise<void> {
  const before = await visibleBusiness(a, id);
  if (!canEditBusiness(a.viewer, before)) throw new WorkError("Only the owner or the person who created this business can edit it.");
  const values = cleanBusiness(input);
  try {
    await a.db.update(workBusinesses).set(values).where(eq(workBusinesses.id, id));
  } catch (err) {
    if (pgCode(err) === "23505") throw new WorkError("A business with that name already exists.");
    throw err;
  }
  const changed = (Object.keys(values) as (keyof typeof values)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(values[k]));
  if (changed.length) {
    await recordActivity(a, {
      eventType: "business_updated",
      entityType: "business",
      entityId: id,
      businessId: id,
      title: `Updated business ${values.name}`,
      details: { fields: changed, before: Object.fromEntries(changed.map((k) => [k, before[k]])), after: Object.fromEntries(changed.map((k) => [k, values[k]])) },
    });
  }
}

export async function setBusinessArchived(a: WorkActor, id: string, archived: boolean): Promise<void> {
  owner(a);
  const b = await business(a.db, id);
  await a.db.update(workBusinesses).set({ archivedAt: archived ? new Date() : null }).where(eq(workBusinesses.id, id));
  await recordActivity(a, { eventType: archived ? "business_archived" : "business_restored", entityType: "business", entityId: id, businessId: id, title: `${archived ? "Archived" : "Restored"} business ${b.name}` });
  await auditOwner(a, archived ? "work.business.archive" : "work.business.restore", "work_business", id, { name: b.name });
}

/** Owner only, and only for a business with no tasks: history is kept, so archive instead. */
export async function deleteBusiness(a: WorkActor, id: string): Promise<void> {
  owner(a);
  const b = await business(a.db, id);
  const [{ n }] = await a.db.select({ n: count() }).from(workTasks).where(eq(workTasks.businessId, id));
  if (Number(n) > 0) throw new WorkError("This business has tasks. Archive it instead, so its history is kept.");
  await a.db.delete(workBusinesses).where(eq(workBusinesses.id, id));
  await recordActivity(a, { eventType: "business_deleted", entityType: "business", entityId: id, businessId: id, title: `Deleted business ${b.name}` });
  await auditOwner(a, "work.business.delete", "work_business", id, { name: b.name });
}

export async function reorderBusinesses(a: WorkActor, orderedIds: string[]): Promise<void> {
  owner(a);
  const rows = await a.db.select({ id: workBusinesses.id }).from(workBusinesses);
  const known = new Set(rows.map((r) => r.id));
  const ids = orderedIds.filter((id) => known.has(id));
  await a.db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) await tx.update(workBusinesses).set({ position: i + 1 }).where(eq(workBusinesses.id, id));
  });
  await recordActivity(a, { eventType: "businesses_reordered", entityType: "business", title: "Reordered businesses", details: { order: ids } });
}

// ---------------------------------------------------------------- categories

export type CategoryInput = { id?: string | null; businessId: string; name: string; icon: string; color: string };

export async function saveCategory(a: WorkActor, input: CategoryInput): Promise<string> {
  const name = input.name.trim();
  if (name.length < 1 || name.length > LIMITS.categoryName) throw new WorkError(`Category names are 1 to ${LIMITS.categoryName} characters.`);
  const icon = /^[a-z0-9-]{1,40}$/.test(input.icon) ? input.icon : "tag";
  const color = /^#[0-9a-f]{6}$/i.test(input.color) ? input.color.toLowerCase() : "#668575";
  try {
    if (input.id) {
      const [cat] = await a.db.select().from(workCategories).where(eq(workCategories.id, input.id)).limit(1);
      if (!cat) throw new WorkError("That category no longer exists.");
      const b = await writableBusiness(a, cat.businessId);
      await a.db.update(workCategories).set({ name, icon, color }).where(eq(workCategories.id, cat.id));
      await recordActivity(a, { eventType: "category_updated", entityType: "category", entityId: cat.id, businessId: b.id, title: `Updated category ${name}`, details: { before: { name: cat.name, icon: cat.icon, color: cat.color }, after: { name, icon, color } } });
      return cat.id;
    }
    const b = await writableBusiness(a, input.businessId);
    const [m] = await a.db.select({ n: max(workCategories.position) }).from(workCategories).where(eq(workCategories.businessId, b.id));
    const [row] = await a.db.insert(workCategories).values({ businessId: b.id, name, icon, color, position: Number(m?.n ?? 0) + 1 }).returning({ id: workCategories.id });
    await recordActivity(a, { eventType: "category_created", entityType: "category", entityId: row.id, businessId: b.id, title: `Added category ${name}` });
    return row.id;
  } catch (err) {
    if (pgCode(err) === "23505") throw new WorkError("This business already has a category with that name.");
    throw err;
  }
}

/** Tasks in the category keep their business and simply lose the category. */
export async function deleteCategory(a: WorkActor, id: string): Promise<void> {
  const [cat] = await a.db.select().from(workCategories).where(eq(workCategories.id, id)).limit(1);
  if (!cat) throw new WorkError("That category no longer exists.");
  const b = await writableBusiness(a, cat.businessId);
  await a.db.delete(workCategories).where(eq(workCategories.id, id));
  await recordActivity(a, { eventType: "category_deleted", entityType: "category", entityId: id, businessId: b.id, title: `Deleted category ${cat.name}` });
}

export async function moveCategory(a: WorkActor, id: string, dir: -1 | 1): Promise<void> {
  const [cat] = await a.db.select().from(workCategories).where(eq(workCategories.id, id)).limit(1);
  if (!cat) throw new WorkError("That category no longer exists.");
  await writableBusiness(a, cat.businessId);
  const list = await a.db.select({ id: workCategories.id }).from(workCategories).where(eq(workCategories.businessId, cat.businessId)).orderBy(asc(workCategories.position), asc(workCategories.name));
  const i = list.findIndex((c) => c.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await a.db.transaction(async (tx) => {
    for (const [k, c] of list.entries()) await tx.update(workCategories).set({ position: k + 1 }).where(eq(workCategories.id, c.id));
  });
}

// ---------------------------------------------------------------- tasks

export type TaskInput = {
  businessId: string;
  categoryId: string | null;
  title: string;
  description: string;
  notes: string;
  priority: TaskPriority;
  createdDate: string | null;
  startDate: string | null;
  deadline: string | null;
  /** Only used on create (like XVSTask); later changes go through changeStatus. */
  status?: TaskStatus;
};

function cleanTask(input: TaskInput, now: Date) {
  const title = input.title.trim();
  if (title.length < 1 || title.length > LIMITS.taskTitle) throw new WorkError(`Task titles are 1 to ${LIMITS.taskTitle} characters.`);
  if (input.notes.length > LIMITS.notes) throw new WorkError("Private notes must be under 5,000 characters.");
  if (input.description.length > LIMITS.description) throw new WorkError("The description is too long.");
  if (input.startDate && input.deadline && input.deadline < input.startDate) throw new WorkError("The deadline can't be before the start date.");
  return {
    title,
    description: sanitizeDescription(input.description),
    notes: input.notes,
    priority: input.priority,
    categoryId: input.categoryId || null,
    createdDate: input.createdDate || todayIn(WORK_ZONE, now),
    startDate: input.startDate || null,
    deadline: input.deadline || null,
  };
}

async function checkCategory(db: Db, categoryId: string | null, businessId: string) {
  if (!categoryId) return;
  const [c] = await db.select({ b: workCategories.businessId }).from(workCategories).where(eq(workCategories.id, categoryId)).limit(1);
  if (!c || c.b !== businessId) throw new WorkError("That category does not belong to the selected business.");
}

export type TaskChange = { task: TaskRow; business: BusinessRow; activityId: string | null; event: "Task added" | "In progress" | "Task done" | null };

export async function createTask(a: WorkActor, input: TaskInput, now = new Date()): Promise<TaskChange> {
  const b = await writableBusiness(a, input.businessId);
  const v = cleanTask(input, now);
  await checkCategory(a.db, v.categoryId, b.id);
  const status = input.status ?? "todo";
  const [task] = await a.db
    .insert(workTasks)
    .values({ ...v, businessId: b.id, status, completedAt: status === "done" ? now : null, createdBy: a.viewer.userId })
    .returning();
  const activityId = await recordActivity(a, {
    eventType: "task_created",
    entityType: "task",
    entityId: task.id,
    businessId: b.id,
    title: `Added task ${task.title}`,
    details: { status: task.status, priority: task.priority, deadline: task.deadline, description: task.description },
  });
  return { task, business: b, activityId, event: "Task added" };
}

const TRACKED = ["title", "description", "notes", "categoryId", "deadline", "priority", "createdDate", "startDate", "businessId"] as const;

/** Edits everything but the status. Moving a task re-checks write access on the target business. */
export async function updateTask(a: WorkActor, taskId: string, input: TaskInput, now = new Date()): Promise<TaskChange> {
  const { task: before } = await taskFor(a, taskId, true);
  const target = input.businessId === before.businessId ? await writableBusiness(a, before.businessId) : await writableBusiness(a, input.businessId);
  const v = cleanTask(input, now);
  await checkCategory(a.db, v.categoryId, target.id);
  const today = todayIn(WORK_ZONE, now);
  // XVSTask rule: a new deadline that is today or later (or none) re-arms the delayed alert.
  const delayedNotifiedAt = before.status === "done" || !v.deadline || v.deadline >= today ? null : before.delayedNotifiedAt;
  const [task] = await a.db
    .update(workTasks)
    .set({ ...v, businessId: target.id, delayedNotifiedAt })
    .where(eq(workTasks.id, taskId))
    .returning();
  const changed = TRACKED.filter((k) => String(before[k] ?? "") !== String(task[k] ?? ""));
  let activityId: string | null = null;
  if (changed.length) {
    activityId = await recordActivity(a, {
      eventType: "task_updated",
      entityType: "task",
      entityId: task.id,
      businessId: task.businessId,
      title: `Updated task ${task.title}`,
      details: { before: Object.fromEntries(changed.map((k) => [k, before[k]])), after: Object.fromEntries(changed.map((k) => [k, task[k]])) },
    });
  }
  return { task, business: target, activityId, event: null };
}

export type StatusInput = { status: TaskStatus; confirm: boolean; confirmCompletion: boolean; note: string };

/** Status needs an explicit confirm, and "done" a second one (XVSTask's PATCH …/status). */
export async function changeStatus(a: WorkActor, taskId: string, input: StatusInput, now = new Date()): Promise<TaskChange> {
  const { task: before, business: b } = await taskFor(a, taskId, true);
  const note = input.note.trim();
  if (note.length > LIMITS.completionNote) throw new WorkError("The completion note must be under 3,000 characters.");
  if (before.status !== input.status && !input.confirm) throw new WorkError("Confirm the status change before saving it.");
  if (input.status === "done" && before.status !== "done" && !input.confirmCompletion) throw new WorkError("Confirm completion before marking this task done.");
  const done = input.status === "done";
  const [task] = await a.db
    .update(workTasks)
    .set({
      status: input.status,
      completedAt: done ? (before.completedAt ?? now) : null,
      completionNote: done ? note || null : null,
      delayedNotifiedAt: done ? null : before.delayedNotifiedAt,
    })
    .where(eq(workTasks.id, taskId))
    .returning();
  if (before.status === input.status) return { task, business: b, activityId: null, event: null };
  const activityId = await recordActivity(a, {
    eventType: "task_status_changed",
    entityType: "task",
    entityId: task.id,
    businessId: b.id,
    title: `Changed ${task.title} to ${STATUS_LABELS[input.status]}`,
    details: { from: before.status, to: input.status, note: done ? note : null },
  });
  return { task, business: b, activityId, event: done ? "Task done" : input.status === "in_progress" ? "In progress" : null };
}

/** Deletes the task only after Cloudinary confirms every attachment is gone (XVSTask rule). */
export async function deleteTask(a: WorkActor, taskId: string, cfg: CloudinaryCfg | null, fetchImpl: typeof fetch = fetch): Promise<{ attachments: number }> {
  const { task, business: b } = await taskFor(a, taskId, true);
  const files = await a.db.select().from(workTaskAttachments).where(eq(workTaskAttachments.taskId, taskId));
  if (files.length && !cfg) throw new WorkError("This task has attachments and Cloudinary isn't configured, so they can't be removed. Nothing was deleted.");
  for (const f of files) {
    const gone = await destroyAsset(cfg!, { publicId: f.cloudinaryPublicId, resourceType: f.resourceType }, fetchImpl);
    if (!gone) throw new WorkError("The task was not deleted because Cloudinary couldn't confirm every attachment was removed. Try again; files already removed are safe.");
  }
  await a.db.delete(workTasks).where(eq(workTasks.id, taskId));
  await recordActivity(a, {
    eventType: "task_deleted",
    entityType: "task",
    entityId: task.id,
    businessId: b.id,
    title: `Deleted task ${task.title}`,
    details: { status: task.status, deadline: task.deadline, attachments_deleted: files.length },
  });
  return { attachments: files.length };
}

// ---------------------------------------------------------------- assignees

/** People who can be assigned in a business: the owner(s), its active members, and its creator. */
export async function assignableUsers(db: Db, businessId: string): Promise<Array<{ id: string; name: string; email: string }>> {
  const [b] = await db.select({ createdBy: workBusinesses.createdBy }).from(workBusinesses).where(eq(workBusinesses.id, businessId)).limit(1);
  if (!b) return [];
  const members = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(workBusinessMembers)
    .innerJoin(users, eq(users.id, workBusinessMembers.userId))
    .innerJoin(workMembers, and(eq(workMembers.userId, users.id), eq(workMembers.active, true)))
    .where(eq(workBusinessMembers.businessId, businessId));
  const admins = await db.select({ id: users.id, name: users.name, email: users.email }).from(roles).innerJoin(users, eq(users.id, roles.userId)).where(eq(roles.role, "admin"));
  const creator = b.createdBy ? await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.id, b.createdBy)) : [];
  const out = new Map<string, { id: string; name: string; email: string }>();
  for (const u of [...admins, ...members, ...creator]) out.set(u.id, u);
  return [...out.values()].sort((x, y) => x.name.localeCompare(y.name));
}

/** Replaces the task's assignees. Returns the newly added user ids (they get an email). */
export async function setAssignees(a: WorkActor, taskId: string, userIds: string[]): Promise<{ added: string[]; removed: string[]; task: TaskRow; business: BusinessRow }> {
  const { task, business: b } = await taskFor(a, taskId, true);
  const allowed = new Set((await assignableUsers(a.db, b.id)).map((u) => u.id));
  const wanted = [...new Set(userIds)];
  const bad = wanted.filter((id) => !allowed.has(id));
  if (bad.length) throw new WorkError("Only people with access to this business can be assigned.");
  const current = (await a.db.select({ userId: workTaskAssignees.userId }).from(workTaskAssignees).where(eq(workTaskAssignees.taskId, taskId))).map((r) => r.userId);
  const added = wanted.filter((id) => !current.includes(id));
  const removed = current.filter((id) => !wanted.includes(id));
  if (removed.length) await a.db.delete(workTaskAssignees).where(and(eq(workTaskAssignees.taskId, taskId), inArray(workTaskAssignees.userId, removed)));
  if (added.length) await a.db.insert(workTaskAssignees).values(added.map((userId) => ({ taskId, userId, assignedBy: a.viewer.userId }))).onConflictDoNothing();
  if (added.length || removed.length) {
    await recordActivity(a, { eventType: "task_assignees_changed", entityType: "task", entityId: taskId, businessId: b.id, title: `Changed who is on ${task.title}`, details: { added, removed } });
  }
  return { added, removed, task, business: b };
}

// ---------------------------------------------------------------- comments

export async function addComment(a: WorkActor, taskId: string, body: string): Promise<{ id: string; task: TaskRow; business: BusinessRow; activityId: string }> {
  const text = body.trim();
  if (!text) throw new WorkError("Write a comment first.");
  if (text.length > LIMITS.comment) throw new WorkError("Comments must be under 5,000 characters.");
  const { task, business: b } = await taskFor(a, taskId, true);
  const [row] = await a.db.insert(workTaskComments).values({ taskId, authorId: a.viewer.userId, authorName: a.viewer.name, body: text }).returning({ id: workTaskComments.id });
  const activityId = await recordActivity(a, { eventType: "comment_added", entityType: "comment", entityId: row.id, businessId: b.id, title: `Commented on ${task.title}`, details: { taskId, comment: text.slice(0, 500) } });
  return { id: row.id, task, business: b, activityId };
}

export async function removeComment(a: WorkActor, commentId: string): Promise<void> {
  const [c] = await a.db.select().from(workTaskComments).where(eq(workTaskComments.id, commentId)).limit(1);
  if (!c || c.deletedAt) throw new WorkError("That comment no longer exists.");
  const { task, business: b } = await taskFor(a, c.taskId, false);
  if (!canRemoveComment(a.viewer, c.authorId)) throw new WorkError("Only the author or the owner can remove a comment.");
  await a.db.update(workTaskComments).set({ deletedAt: new Date() }).where(eq(workTaskComments.id, commentId));
  await recordActivity(a, { eventType: "comment_removed", entityType: "comment", entityId: commentId, businessId: b.id, title: `Removed a comment on ${task.title}` });
}

// ---------------------------------------------------------------- attachments

async function attachmentCount(db: Db, taskId: string) {
  const [{ n }] = await db.select({ n: count() }).from(workTaskAttachments).where(eq(workTaskAttachments.taskId, taskId));
  return Number(n);
}

export async function signAttachment(a: WorkActor, taskId: string, file: { fileName: string; size: number; mimeType: string }, cfg: CloudinaryCfg): Promise<SignedUpload> {
  await taskFor(a, taskId, true);
  if ((await attachmentCount(a.db, taskId)) >= LIMITS.attachmentsPerTask) throw new WorkError("A task can have at most 10 attachments.");
  try {
    return signUpload(cfg, taskId, checkFileClaim(file));
  } catch (err) {
    if (err instanceof AttachmentError) throw new WorkError(err.message);
    throw err;
  }
}

export type RegisterInput = { publicId: string; resourceType: ResourceType; fileName: string; mimeType: string };

/**
 * Verifies a finished direct upload on Cloudinary (it exists, is private, ≤10 MB, and its
 * first bytes match the extension), then stores the metadata. A bad file is deleted again.
 */
export async function registerAttachment(a: WorkActor, taskId: string, input: RegisterInput, cfg: CloudinaryCfg, fetchImpl: typeof fetch = fetch) {
  const { task, business: b } = await taskFor(a, taskId, true);
  if (!input.publicId.startsWith(taskPrefix(cfg, taskId)) || input.publicId.includes("..")) throw new WorkError("That upload doesn't belong to this task.");
  let claim;
  try {
    claim = checkFileClaim({ fileName: input.fileName, size: 1, mimeType: input.mimeType });
  } catch (err) {
    if (err instanceof AttachmentError) throw new WorkError(err.message);
    throw err;
  }
  if (claim.resource !== input.resourceType) throw new WorkError("The file type does not match its name.");
  const reject = async (message: string): Promise<never> => {
    await destroyAsset(cfg, { publicId: input.publicId, resourceType: input.resourceType }, fetchImpl);
    throw new WorkError(message);
  };
  let asset;
  try {
    asset = await fetchAsset(cfg, input.resourceType, input.publicId, fetchImpl);
  } catch (err) {
    if (err instanceof AttachmentError) throw new WorkError(err.message);
    throw err;
  }
  if (!asset) throw new WorkError("The upload wasn't found on Cloudinary. Try again.");
  if (asset.type !== "authenticated") return reject("The upload was not private. It was removed.");
  if (asset.bytes <= 0 || asset.bytes > LIMITS.attachmentBytes) return reject("Each attachment must be 10 MB or smaller. The upload was removed.");
  const head = await fetchHead(downloadUrl(cfg, { publicId: asset.publicId, resourceType: input.resourceType, format: asset.format }), 4096, fetchImpl).catch(() => null);
  if (!head || !magicMatches(claim.extension, head)) return reject("The file content does not match its name or a supported format. The upload was removed.");
  if ((await attachmentCount(a.db, taskId)) >= LIMITS.attachmentsPerTask) return reject("A task can have at most 10 attachments.");
  const [row] = await a.db
    .insert(workTaskAttachments)
    .values({
      taskId,
      cloudinaryAssetId: asset.assetId,
      cloudinaryPublicId: asset.publicId,
      resourceType: input.resourceType,
      deliveryType: "authenticated",
      format: asset.format,
      version: asset.version,
      fileName: claim.fileName,
      mimeType: claim.mimeType,
      sizeBytes: asset.bytes,
      uploadedBy: a.viewer.userId,
      uploadedByUsername: a.viewer.email,
    })
    .onConflictDoNothing()
    .returning({ id: workTaskAttachments.id });
  if (!row) throw new WorkError("That file is already attached.");
  await recordActivity(a, { eventType: "attachment_added", entityType: "attachment", entityId: row.id, businessId: b.id, title: `Attached ${claim.fileName} to ${task.title}`, details: { taskId, size: asset.bytes } });
  return { id: row.id };
}

export async function removeAttachment(a: WorkActor, attachmentId: string, cfg: CloudinaryCfg | null, fetchImpl: typeof fetch = fetch): Promise<void> {
  const [f] = await a.db.select().from(workTaskAttachments).where(eq(workTaskAttachments.id, attachmentId)).limit(1);
  if (!f) throw new WorkError("That attachment no longer exists.");
  const { task, business: b } = await taskFor(a, f.taskId, true);
  if (!cfg) throw new WorkError("Cloudinary isn't configured, so the file can't be removed.");
  if (!(await destroyAsset(cfg, { publicId: f.cloudinaryPublicId, resourceType: f.resourceType }, fetchImpl))) {
    throw new WorkError("Cloudinary couldn't confirm the file was removed. Try again.");
  }
  await a.db.delete(workTaskAttachments).where(eq(workTaskAttachments.id, attachmentId));
  await recordActivity(a, { eventType: "attachment_removed", entityType: "attachment", entityId: attachmentId, businessId: b.id, title: `Removed ${f.fileName} from ${task.title}` });
}

/** An attachment the viewer may open (read access is enough). */
export async function attachmentForViewer(a: WorkActor, attachmentId: string) {
  const [f] = await a.db.select().from(workTaskAttachments).where(eq(workTaskAttachments.id, attachmentId)).limit(1);
  if (!f) return null;
  try {
    await taskFor(a, f.taskId, false);
  } catch {
    return null;
  }
  return f;
}

// ---------------------------------------------------------------- members (owner)

export type MemberAccess = Record<string, MemberPermission | "none">;

/**
 * Adds a person to Work: the account (no password: they set one from the emailed link), the
 * `team` role for /hub, an active member row and their business access.
 */
export async function addMember(a: WorkActor, input: { email: string; name: string; access: MemberAccess }): Promise<{ userId: string; created: boolean }> {
  owner(a);
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new WorkError("Enter a valid email address.");
  const name = input.name.trim().slice(0, 80) || email.split("@")[0];
  let [user] = await a.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  const created = !user;
  // The owner vouches for the address (the password link goes to it), so it counts as verified:
  // that is what lets "Continue with Google" link to this account (sign-up itself stays off).
  if (!user) [user] = await a.db.insert(users).values({ email, name, emailVerified: true }).returning({ id: users.id });
  await a.db.insert(roles).values({ userId: user.id, role: "team", grantedBy: a.viewer.userId }).onConflictDoNothing();
  await a.db.insert(workMembers).values({ userId: user.id, active: true }).onConflictDoUpdate({ target: workMembers.userId, set: { active: true } });
  await writeAccess(a, user.id, input.access);
  await recordActivity(a, { eventType: "member_added", entityType: "user", entityId: user.id, title: `Added ${name} to Work`, details: { created } });
  await auditOwner(a, "work.member.add", "user", user.id, { created });
  return { userId: user.id, created };
}

async function writeAccess(a: WorkActor, userId: string, access: MemberAccess) {
  const ids = Object.keys(access);
  const known = new Set(ids.length ? (await a.db.select({ id: workBusinesses.id }).from(workBusinesses).where(inArray(workBusinesses.id, ids))).map((r) => r.id) : []);
  await a.db.transaction(async (tx) => {
    for (const [businessId, p] of Object.entries(access)) {
      if (!known.has(businessId)) continue;
      if (p === "none") await tx.delete(workBusinessMembers).where(and(eq(workBusinessMembers.userId, userId), eq(workBusinessMembers.businessId, businessId)));
      else
        await tx
          .insert(workBusinessMembers)
          .values({ userId, businessId, permission: p })
          .onConflictDoUpdate({ target: [workBusinessMembers.userId, workBusinessMembers.businessId], set: { permission: p } });
    }
  });
}

export async function updateMember(a: WorkActor, userId: string, input: { name: string; access: MemberAccess }): Promise<void> {
  owner(a);
  const [m] = await a.db.select().from(workMembers).where(eq(workMembers.userId, userId)).limit(1);
  if (!m) throw new WorkError("That person isn't a Work member.");
  const name = input.name.trim().slice(0, 80);
  if (name) await a.db.update(users).set({ name }).where(eq(users.id, userId));
  const before = await a.db.select().from(workBusinessMembers).where(eq(workBusinessMembers.userId, userId));
  await writeAccess(a, userId, input.access);
  await recordActivity(a, { eventType: "member_updated", entityType: "user", entityId: userId, title: `Updated access for ${name || "a member"}`, details: { before: Object.fromEntries(before.map((r) => [r.businessId, r.permission])), after: input.access } });
  await auditOwner(a, "work.member.access", "user", userId, { access: input.access });
}

/** Disable keeps the access matrix on file and signs the person out everywhere. */
export async function setMemberActive(a: WorkActor, userId: string, active: boolean): Promise<void> {
  owner(a);
  if (userId === a.viewer.userId) throw new WorkError("You can't disable yourself.");
  const res = await a.db.update(workMembers).set({ active }).where(eq(workMembers.userId, userId)).returning({ id: workMembers.userId });
  if (!res.length) throw new WorkError("That person isn't a Work member.");
  if (!active) await a.db.delete(sessions).where(eq(sessions.userId, userId));
  await recordActivity(a, { eventType: active ? "member_enabled" : "member_disabled", entityType: "user", entityId: userId, title: active ? "Re-enabled a member" : "Disabled a member" });
  await auditOwner(a, active ? "work.member.enable" : "work.member.disable", "user", userId);
}

/** Removes Work access (assignments and the member row). The account itself stays. */
export async function removeMember(a: WorkActor, userId: string): Promise<void> {
  owner(a);
  if (userId === a.viewer.userId) throw new WorkError("You can't remove yourself.");
  await a.db.delete(workBusinessMembers).where(eq(workBusinessMembers.userId, userId));
  await a.db.delete(workTaskAssignees).where(eq(workTaskAssignees.userId, userId));
  await a.db.delete(workMembers).where(eq(workMembers.userId, userId));
  await recordActivity(a, { eventType: "member_removed", entityType: "user", entityId: userId, title: "Removed a member from Work" });
  await auditOwner(a, "work.member.remove", "user", userId);
}

/** Used by the delayed sweep and tests: the open, overdue, not-yet-alerted tasks (Dhaka date). */
export function overdueWhere(today: string) {
  return sql`${workTasks.status} <> 'done' and ${workTasks.deadline} < ${today}::date and ${workTasks.delayedNotifiedAt} is null`;
}

export type { BusinessRef };
