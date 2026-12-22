"use server";

import { asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { env } from "@/env";
import { getAuth } from "@/lib/auth";
import { TASK_PRIORITIES, TASK_STATUSES, workBusinesses, workTaskAssignees } from "@/lib/db/schema";
import { siteUrl } from "@/lib/site-url";
import { checkbox, formObject, isoDate } from "@/modules/admin/form-data";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { sendEmail } from "@/modules/email";
import type { SignedUpload } from "./attachments";
import { LIMITS } from "./constants";
import { isValidZone } from "./dates";
import { attachmentConfig, workContext } from "./context";
import { notifyAssigned, notifyComment, notifyOwnerSince, notifyTaskChange, type NotifyDeps } from "./notify";
import { nudge } from "./ordering";
import {
  addComment,
  addMember,
  changeStatus,
  createBusiness,
  createTask,
  deleteBusiness,
  deleteCategory,
  deleteTask,
  moveCategory,
  registerAttachment,
  removeAttachment,
  removeComment,
  removeMember,
  reorderBusinesses,
  saveCategory,
  setAssignees,
  setBusinessArchived,
  setMemberActive,
  signAttachment,
  updateBusiness,
  updateMember,
  updateTask,
  usersWhoCanSee,
  WorkError,
  type MemberAccess,
  type WorkActor,
} from "./service";
import { ownerPrefsSchema, saveOwnerPrefs } from "./settings";

/**
 * Server actions for both Work UIs (/hub/work for members, /admin/work for the owner). Every
 * action re-checks the session and the viewer's access on the row's real business (service.ts);
 * nothing from the browser is trusted but ids and field values. Emails go out after the response.
 */

const PATHS = ["/hub/work", "/admin/work"];
const uuid = z.uuid({ error: "Something is out of date. Refresh the page and try again." });
const optUuid = z
  .string()
  .trim()
  .default("")
  .transform((s) => s || null)
  .pipe(uuid.nullable());

function refresh() {
  for (const p of PATHS) revalidatePath(p);
}

const deps = (a: WorkActor): NotifyDeps => ({ db: a.db, send: sendEmail, base: siteUrl() });

/** Runs a change: session first (redirects pass through), then friendly errors, then emails. */
async function run(fn: (a: WorkActor) => Promise<ActionState>): Promise<ActionState> {
  const a = await workContext();
  const since = new Date(Date.now() - 2000);
  try {
    const result = await fn(a);
    if (result.status === "ok") {
      refresh();
      after(() => notifyOwnerSince(deps(a), a.viewer, since));
    }
    return result;
  } catch (err) {
    if (err instanceof WorkError) return fail(err.message);
    const code = (err as { code?: string; cause?: { code?: string } })?.cause?.code ?? (err as { code?: string })?.code;
    console.error(JSON.stringify({ event: "work.action_failed", code: code ?? null, name: (err as Error)?.name ?? null }));
    return fail("Something went wrong. Please try again.");
  }
}

// ------------------------------------------------------------------ businesses

const businessSchema = z.object({
  id: optUuid,
  name: z.string().trim().min(1, { error: "Add a business name." }).max(LIMITS.businessName, { error: `Keep it under ${LIMITS.businessName} characters.` }),
  websiteUrl: z.string().trim().max(500).default(""),
  notificationEmails: z.string().max(2000).default(""),
  emailNotifications: checkbox,
});

export async function saveBusinessAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = businessSchema.safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  const { id, ...input } = p.data;
  return run(async (a) => {
    if (id) {
      await updateBusiness(a, id, input);
      return ok("Business saved.");
    }
    const newId = await createBusiness(a, input);
    return ok("Business added with the default categories.", { id: newId });
  });
}

export async function archiveBusinessAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ id: uuid, archived: checkbox }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    await setBusinessArchived(a, p.data.id, p.data.archived);
    return ok(p.data.archived ? "Business archived. It's read-only until restored." : "Business restored.");
  });
}

export async function deleteBusinessAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ id: uuid }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    await deleteBusiness(a, p.data.id);
    return ok("Business deleted.", { redirectTo: "/admin/work?view=businesses" });
  });
}

export async function moveBusinessAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ id: uuid, dir: z.enum(["-1", "1"]) }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    const rows = await a.db.select({ id: workBusinesses.id }).from(workBusinesses).orderBy(asc(workBusinesses.position), asc(workBusinesses.name));
    await reorderBusinesses(a, nudge(rows, p.data.id, Number(p.data.dir) as -1 | 1).map((r) => r.id));
    return ok("Order saved.");
  });
}

// ------------------------------------------------------------------ categories

const categorySchema = z.object({
  id: optUuid,
  businessId: uuid,
  name: z.string().trim().min(1, { error: "Add a category name." }).max(LIMITS.categoryName, { error: `Keep it under ${LIMITS.categoryName} characters.` }),
  icon: z.string().trim().max(40).default("tag"),
  color: z.string().trim().max(7).default("#668575"),
});

export async function saveCategoryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = categorySchema.safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    const id = await saveCategory(a, p.data);
    return ok(p.data.id ? "Category saved." : "Category added.", { id });
  });
}

export async function deleteCategoryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ id: uuid }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    await deleteCategory(a, p.data.id);
    return ok("Category deleted. Its tasks keep their business.");
  });
}

export async function moveCategoryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ id: uuid, dir: z.enum(["-1", "1"]) }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    await moveCategory(a, p.data.id, Number(p.data.dir) as -1 | 1);
    return ok("Order saved.");
  });
}

// ------------------------------------------------------------------ tasks

const taskSchema = z.object({
  id: optUuid,
  businessId: uuid,
  categoryId: optUuid,
  title: z.string().trim().min(1, { error: "Add a title." }).max(LIMITS.taskTitle, { error: `Keep it under ${LIMITS.taskTitle} characters.` }),
  description: z.string().max(LIMITS.description, { error: "The description is too long." }).default(""),
  notes: z.string().max(LIMITS.notes, { error: "Private notes must be under 5,000 characters." }).default(""),
  priority: z.enum(TASK_PRIORITIES).default("normal"),
  status: z.enum(TASK_STATUSES).default("todo"),
  createdDate: isoDate,
  startDate: isoDate,
  deadline: isoDate,
});

export async function saveTaskAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = taskSchema.safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  const { id, ...input } = p.data;
  return run(async (a) => {
    if (id) {
      const change = await updateTask(a, id, input);
      return ok("Task saved.", { id: change.task.id });
    }
    const change = await createTask(a, input);
    after(() => notifyTaskChange(deps(a), change));
    return ok("Task added.", { id: change.task.id, redirectTo: `${a.viewer.isOwner && fd.get("area") === "admin" ? "/admin/work" : "/hub/work"}?task=${change.task.id}` });
  });
}

const statusSchema = z.object({
  taskId: uuid,
  status: z.enum(TASK_STATUSES),
  confirm: checkbox,
  confirmCompletion: checkbox,
  note: z.string().max(LIMITS.completionNote, { error: "The completion note must be under 3,000 characters." }).default(""),
});

export async function changeStatusAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = statusSchema.safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  const { taskId, ...input } = p.data;
  return run(async (a) => {
    const change = await changeStatus(a, taskId, input);
    after(() => notifyTaskChange(deps(a), change));
    return ok(change.activityId ? "Status updated." : "Saved.");
  });
}

export async function deleteTaskAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ taskId: uuid, back: z.string().default("/hub/work") }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  const back = p.data.back.startsWith("/admin/work") || p.data.back.startsWith("/hub/work") ? p.data.back.replace(/[?&]task=[^&]*/, "") : "/hub/work";
  return run(async (a) => {
    const r = await deleteTask(a, p.data.taskId, attachmentConfig());
    return ok(r.attachments ? `Task deleted with its ${r.attachments} attachment${r.attachments === 1 ? "" : "s"}.` : "Task deleted.", { redirectTo: back });
  });
}

export async function setAssigneesAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ taskId: uuid, userIds: z.array(uuid).max(50) }).safeParse({ taskId: fd.get("taskId"), userIds: fd.getAll("userId").filter((v) => typeof v === "string") });
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    const r = await setAssignees(a, p.data.taskId, p.data.userIds);
    if (r.added.length) after(() => notifyAssigned(deps(a), a.viewer, r.added, r.task, r.business));
    return ok(r.added.length || r.removed.length ? "Assignees saved." : "No change.");
  });
}

// ------------------------------------------------------------------ comments

export async function addCommentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z
    .object({ taskId: uuid, body: z.string().trim().min(1, { error: "Write a comment first." }).max(LIMITS.comment, { error: "Comments must be under 5,000 characters." }) })
    .safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    const c = await addComment(a, p.data.taskId, p.data.body);
    const assigned = (await a.db.select({ id: workTaskAssignees.userId }).from(workTaskAssignees).where(eq(workTaskAssignees.taskId, p.data.taskId))).map((r) => r.id);
    const assignees = await usersWhoCanSee(a.db, assigned, c.business, env().ADMIN_EMAILS);
    if (assignees.length) after(() => notifyComment(deps(a), a.viewer, assignees, c.task, c.business, { id: c.id, body: p.data.body }));
    return ok("Comment posted.", { id: c.id });
  });
}

export async function removeCommentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ id: uuid }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    await removeComment(a, p.data.id);
    return ok("Comment removed.");
  });
}

// ------------------------------------------------------------------ attachments

export type SignResult = { ok: true; upload: SignedUpload } | { ok: false; message: string };

/** Step 1 of a direct upload: a short-lived Cloudinary signature for one file on one task. */
export async function signAttachmentAction(taskId: string, file: { fileName: string; size: number; mimeType: string }): Promise<SignResult> {
  const a = await workContext();
  const cfg = attachmentConfig();
  if (!cfg) return { ok: false, message: "File uploads aren't set up yet (Cloudinary keys are missing)." };
  const p = z.object({ taskId: uuid, fileName: z.string().min(1).max(255), size: z.number().int().min(1).max(LIMITS.attachmentBytes), mimeType: z.string().max(200) }).safeParse({ taskId, ...file });
  if (!p.success) return { ok: false, message: p.error.issues[0]?.message ?? "That file can't be uploaded." };
  try {
    return { ok: true, upload: await signAttachment(a, p.data.taskId, p.data, cfg) };
  } catch (err) {
    if (err instanceof WorkError) return { ok: false, message: err.message };
    console.error(JSON.stringify({ event: "work.sign_failed" }));
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}

/** Step 2: after the browser uploaded straight to Cloudinary, verify the file and attach it. */
export async function registerAttachmentAction(taskId: string, input: { publicId: string; resourceType: string; fileName: string; mimeType: string }): Promise<ActionState> {
  const p = z
    .object({ taskId: uuid, publicId: z.string().min(1).max(400), resourceType: z.enum(["image", "raw"]), fileName: z.string().min(1).max(255), mimeType: z.string().max(200) })
    .safeParse({ taskId, ...input });
  if (!p.success) return fail("That upload can't be attached.");
  const cfg = attachmentConfig();
  if (!cfg) return fail("File uploads aren't set up yet.");
  const { taskId: id, ...rest } = p.data;
  return run(async (a) => {
    await registerAttachment(a, id, rest, cfg);
    return ok("File attached.");
  });
}

export async function removeAttachmentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ id: uuid }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    await removeAttachment(a, p.data.id, attachmentConfig());
    return ok("Attachment removed.");
  });
}

// ------------------------------------------------------------------ members (owner)

function accessFrom(fd: FormData): MemberAccess {
  const out: MemberAccess = {};
  for (const [k, v] of fd.entries()) {
    const m = /^access:([0-9a-f-]{36})$/.exec(k);
    if (m && (v === "read" || v === "write" || v === "none")) out[m[1]] = v;
  }
  return out;
}

async function sendInvite(email: string) {
  try {
    await getAuth().api.requestPasswordReset({ body: { email, redirectTo: "/reset-password" } });
  } catch {
    console.error(JSON.stringify({ event: "work.invite_failed" }));
  }
}

export async function addMemberAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ email: z.email({ error: "Enter a valid email address." }).max(254), name: z.string().trim().max(80).default("") }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    const r = await addMember(a, { ...p.data, access: accessFrom(fd) });
    if (r.created) after(() => sendInvite(p.data.email.toLowerCase()));
    return ok(r.created ? "Member added. They'll get an email to set a password." : "Member added. They can sign in with their existing account.", { id: r.userId });
  });
}

export async function updateMemberAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ userId: uuid, name: z.string().trim().max(80).default("") }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    await updateMember(a, p.data.userId, { name: p.data.name, access: accessFrom(fd) });
    return ok("Access saved.");
  });
}

export async function setMemberActiveAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ userId: uuid, active: checkbox }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    await setMemberActive(a, p.data.userId, p.data.active);
    return ok(p.data.active ? "Member re-enabled." : "Member disabled and signed out everywhere.");
  });
}

export async function removeMemberAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ userId: uuid }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    await removeMember(a, p.data.userId);
    return ok("Removed from Work. Their account remains.");
  });
}

export async function resendInviteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const p = z.object({ email: z.email().max(254) }).safeParse(formObject(fd));
  if (!p.success) return zodFail(p.error);
  return run(async (a) => {
    if (!a.viewer.isOwner) throw new WorkError("Only the owner can do that.");
    after(() => sendInvite(p.data.email.toLowerCase()));
    return ok("Password link sent.");
  });
}

// ------------------------------------------------------------------ owner settings

export async function savePrefsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = formObject(fd);
  const p = ownerPrefsSchema
    .extend({ activityEmail: z.union([z.literal(""), z.email({ error: "Enter a valid email address." })]).default("") })
    .safeParse({
      activityEmail: (raw.activityEmail ?? "").trim().toLowerCase(),
      activityEmailEnabled: raw.activityEmailEnabled === "on",
      deadlineRemindersEnabled: raw.deadlineRemindersEnabled === "on",
      timezone: raw.timezone,
    });
  if (!p.success) return zodFail(p.error);
  if (!isValidZone(p.data.timezone)) return fail("Pick a time zone from the list.", { timezone: "Pick a time zone from the list." });
  return run(async (a) => {
    if (!a.viewer.isOwner) throw new WorkError("Only the owner can do that.");
    await saveOwnerPrefs(a.db, p.data, a.viewer.userId);
    return ok("Notification settings saved.");
  });
}
