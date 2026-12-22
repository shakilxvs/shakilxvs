import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { roles, users, workActivityLog, workCategories, workReminderRuns, workTaskAttachments, workTaskComments, workTasks, workBusinesses } from "@/lib/db/schema";
import type { SendEmailInput } from "@/modules/email/send";
import { DEFAULT_CATEGORIES } from "@/modules/work/constants";
import { runWorkSweep } from "@/modules/work/reminders";
import {
  addComment,
  addMember,
  changeStatus,
  createBusiness,
  createTask,
  deleteCategory,
  deleteTask,
  loadViewer,
  removeComment,
  setAssignees,
  setBusinessArchived,
  setMemberActive,
  updateMember,
  updateTask,
  usersWhoCanSee,
  WorkError,
  type TaskInput,
  type WorkActor,
} from "@/modules/work/service";
import { saveOwnerPrefs } from "@/modules/work/settings";

// Real Postgres (in-memory PGlite) with the generated migrations, including 0004_work.
let db: Db;
let ownerA: WorkActor;
let ownerId: string;
let acme: string;
let beta: string;
let aliceId: string;
let bobId: string;
const NOW = new Date("2026-12-22T06:00:00Z"); // 12:00 in Dhaka, 01:00 in New York

const actor = async (id: string, name: string, email: string, isOwner = false): Promise<WorkActor> => ({ db, viewer: await loadViewer(db, { id, name, email }, isOwner), ip: "127.0.0.1", userAgent: "vitest" });
const task = (over: Partial<TaskInput> = {}): TaskInput => ({ businessId: acme, categoryId: null, title: "Build the header", description: "<p>Hi</p>", notes: "", priority: "normal", createdDate: null, startDate: null, deadline: null, ...over });
const fail = async (p: Promise<unknown>, msg: RegExp) => {
  await expect(p).rejects.toBeInstanceOf(WorkError);
  await expect(p).rejects.toThrow(msg);
};

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  const [o] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  await db.insert(roles).values({ userId: o.id, role: "admin" });
  ownerId = o.id;
  ownerA = await actor(o.id, "Owner", "owner@example.com", true);
  acme = await createBusiness(ownerA, { name: "Acme", websiteUrl: "acme.example.com", notificationEmails: "ops@example.com", emailNotifications: true });
  beta = await createBusiness(ownerA, { name: "Beta", websiteUrl: "", notificationEmails: "", emailNotifications: false });
  aliceId = (await addMember(ownerA, { email: "Alice@Example.com", name: "Alice", access: { [acme]: "write" } })).userId;
  bobId = (await addMember(ownerA, { email: "bob@example.com", name: "Bob", access: { [acme]: "read" } })).userId;
});

describe("businesses and members", () => {
  it("seeds the 32 default categories and refuses duplicate names", async () => {
    expect(await db.select().from(workCategories).where(eq(workCategories.businessId, acme))).toHaveLength(DEFAULT_CATEGORIES.length);
    expect(DEFAULT_CATEGORIES).toHaveLength(32);
    await fail(createBusiness(ownerA, { name: "acme", websiteUrl: "", notificationEmails: "", emailNotifications: false }), /already exists/);
    await fail(createBusiness(ownerA, { name: "Gamma", websiteUrl: "", notificationEmails: "nope", emailNotifications: true }), /don't look right/);
  });

  it("invited members get the team role, a verified address and their access", async () => {
    const [alice] = await db.select().from(users).where(eq(users.id, aliceId));
    expect(alice).toMatchObject({ email: "alice@example.com", emailVerified: true });
    expect(await db.select().from(roles).where(eq(roles.userId, aliceId))).toEqual([expect.objectContaining({ role: "team" })]);
    const v = (await actor(aliceId, "Alice", "alice@example.com")).viewer;
    expect(v.permissions.get(acme)).toBe("write");
    expect(v.permissions.has(beta)).toBe(false);
  });

  it("members can't manage the workspace", async () => {
    const alice = await actor(aliceId, "Alice", "alice@example.com");
    await fail(addMember(alice, { email: "x@example.com", name: "X", access: {} }), /Only the owner/);
    await fail(setMemberActive(ownerA, ownerId, false), /yourself/);
  });
});

describe("task lifecycle with permissions", () => {
  let taskId: string;

  it("a writer creates a task; a reader and an outsider can't", async () => {
    const alice = await actor(aliceId, "Alice", "alice@example.com");
    const bob = await actor(bobId, "Bob", "bob@example.com");
    const res = await createTask(alice, task({ description: '<p onclick="x()">Hi<script>bad()</script></p>' }), NOW);
    taskId = res.task.id;
    expect(res.event).toBe("Task added");
    expect(res.task.description).toBe("<p>Hi</p>");
    expect(res.task.createdDate).toBe("2026-12-22");
    await fail(createTask(bob, task(), NOW), /read-only/);
    await fail(createTask(alice, task({ businessId: beta }), NOW), /no longer exists/);
  });

  it("validates dates and categories", async () => {
    await fail(createTask(ownerA, task({ startDate: "2026-12-10", deadline: "2026-12-01" }), NOW), /before the start date/);
    const [otherCat] = await db.select().from(workCategories).where(eq(workCategories.businessId, beta)).limit(1);
    await fail(createTask(ownerA, task({ categoryId: otherCat.id }), NOW), /does not belong/);
  });

  it("assigns only people with access to the business", async () => {
    const res = await setAssignees(ownerA, taskId, [aliceId, bobId]);
    expect(res.added.sort()).toEqual([aliceId, bobId].sort());
    const outsider = (await addMember(ownerA, { email: "carol@example.com", name: "Carol", access: { [beta]: "write" } })).userId;
    await fail(setAssignees(ownerA, taskId, [outsider]), /Only people with access/);
    expect((await setAssignees(ownerA, taskId, [aliceId])).removed).toEqual([bobId]);
  });

  it("comments: writers add, readers can't; only the author or owner removes", async () => {
    const alice = await actor(aliceId, "Alice", "alice@example.com");
    const bob = await actor(bobId, "Bob", "bob@example.com");
    const c = await addComment(alice, taskId, "  Looks good  ");
    await fail(addComment(bob, taskId, "Hi"), /read-only/);
    await fail(addComment(alice, taskId, "   "), /Write a comment/);
    await removeComment(ownerA, c.id);
    const [row] = await db.select().from(workTaskComments).where(eq(workTaskComments.id, c.id));
    expect(row.body).toBe("Looks good");
    expect(row.deletedAt).not.toBeNull();
    await fail(removeComment(alice, c.id), /no longer exists/);
  });

  it("status needs a confirm, and done needs a completion confirm", async () => {
    const alice = await actor(aliceId, "Alice", "alice@example.com");
    await fail(changeStatus(alice, taskId, { status: "in_progress", confirm: false, confirmCompletion: false, note: "" }, NOW), /Confirm the status/);
    expect((await changeStatus(alice, taskId, { status: "in_progress", confirm: true, confirmCompletion: false, note: "" }, NOW)).event).toBe("In progress");
    await fail(changeStatus(alice, taskId, { status: "done", confirm: true, confirmCompletion: false, note: "" }, NOW), /Confirm completion/);
    const done = await changeStatus(alice, taskId, { status: "done", confirm: true, confirmCompletion: true, note: "Shipped" }, NOW);
    expect(done.event).toBe("Task done");
    expect(done.task).toMatchObject({ status: "done", completionNote: "Shipped" });
    expect(done.task.completedAt?.toISOString()).toBe(NOW.toISOString());
    const reopened = await changeStatus(ownerA, taskId, { status: "todo", confirm: true, confirmCompletion: false, note: "" }, NOW);
    expect(reopened.task).toMatchObject({ completedAt: null, completionNote: null });
  });

  it("history records each change with the actor", async () => {
    const rows = await db.select().from(workActivityLog).where(eq(workActivityLog.entityId, taskId));
    expect(rows.map((r) => r.eventType)).toEqual(expect.arrayContaining(["task_created", "task_assignees_changed", "task_status_changed"]));
    expect(rows.find((r) => r.eventType === "task_created")?.actorId).toBe(aliceId);
  });

  it("archived businesses are read-only; deleting a task with files needs Cloudinary to confirm", async () => {
    const t = await createTask(ownerA, task({ title: "With a file" }), NOW);
    await db.insert(workTaskAttachments).values({ taskId: t.task.id, cloudinaryAssetId: "a1", cloudinaryPublicId: "x/work-attachments/a", resourceType: "image", fileName: "a.png", mimeType: "image/png", sizeBytes: 10 });
    await fail(deleteTask(ownerA, t.task.id, null), /Cloudinary isn't configured/);
    const cfg = { cloud: "demo", apiKey: "k", apiSecret: "s", folder: "x" };
    const refuse = (async () => new Response(JSON.stringify({ result: "error" }), { status: 500 })) as unknown as typeof fetch;
    await fail(deleteTask(ownerA, t.task.id, cfg, refuse), /couldn't confirm/);
    expect(await db.select().from(workTasks).where(eq(workTasks.id, t.task.id))).toHaveLength(1);
    const ok = (async () => new Response(JSON.stringify({ result: "ok" }))) as unknown as typeof fetch;
    expect(await deleteTask(ownerA, t.task.id, cfg, ok)).toEqual({ attachments: 1 });
    expect(await db.select().from(workTasks).where(eq(workTasks.id, t.task.id))).toHaveLength(0);

    await setBusinessArchived(ownerA, beta, true);
    await fail(createTask(ownerA, task({ businessId: beta }), NOW), /archived/);
    await setBusinessArchived(ownerA, beta, false);
  });

  it("deleting a category keeps its tasks in the business (FK clears only category_id)", async () => {
    const [cat] = await db.select().from(workCategories).where(eq(workCategories.businessId, acme)).limit(1);
    const t = await createTask(ownerA, task({ title: "Categorised", categoryId: cat.id }), NOW);
    await deleteCategory(ownerA, cat.id);
    const [after] = await db.select().from(workTasks).where(eq(workTasks.id, t.task.id));
    expect(after).toMatchObject({ categoryId: null, businessId: acme });
  });

  it("disabling a member removes their access at once", async () => {
    await setMemberActive(ownerA, bobId, false);
    const bob = await actor(bobId, "Bob", "bob@example.com");
    expect(bob.viewer.active).toBe(false);
    await fail(addComment(bob, taskId, "Hi"), /no longer exists/);
    await setMemberActive(ownerA, bobId, true);
  });

  it("task emails only reach assignees who can still see the business", async () => {
    const [biz] = await db.select().from(workBusinesses).where(eq(workBusinesses.id, acme));
    const all = [ownerId, aliceId, bobId];
    const admins = ["owner@example.com"];
    expect((await usersWhoCanSee(db, all, biz, admins)).sort()).toEqual([...all].sort());
    // Bob is disabled, Alice loses access to Acme: assignments stay, emails stop.
    await setMemberActive(ownerA, bobId, false);
    await updateMember(ownerA, aliceId, { name: "Alice", access: { [acme]: "none" } });
    expect(await usersWhoCanSee(db, all, biz, admins)).toEqual([ownerId]);
    // An admin role without an allow-listed email isn't the owner.
    expect(await usersWhoCanSee(db, [ownerId], biz, [])).toEqual([]);
    await setMemberActive(ownerA, bobId, true);
    await updateMember(ownerA, aliceId, { name: "Alice", access: { [acme]: "write" } });
  });
});

describe("reminder sweep", () => {
  const sent: SendEmailInput[] = [];
  const send = async (m: SendEmailInput) => {
    sent.push(m);
    return { status: "sent", id: `msg_${sent.length}` };
  };
  let lateId: string;

  beforeAll(async () => {
    await saveOwnerPrefs(db, { activityEmail: "owner@example.com", activityEmailEnabled: true, deadlineRemindersEnabled: true, timezone: "America/New_York" }, ownerId);
    lateId = (await createTask(ownerA, task({ title: "Late one", deadline: "2026-12-20" }), NOW)).task.id;
    await createTask(ownerA, task({ title: "Due in two days", deadline: "2026-12-24" }), NOW);
    await createTask(ownerA, task({ title: "Due in a week", deadline: "2026-12-29", priority: "urgent" }), NOW);
    const done = await createTask(ownerA, task({ title: "Done already", deadline: "2026-12-24", status: "done" }), NOW);
    expect(done.task.status).toBe("done");
    await createTask(ownerA, task({ businessId: beta, title: "Archived biz task", deadline: "2026-12-24" }), NOW);
    await setBusinessArchived(ownerA, beta, true);
  });

  it("before 09:00 in the owner's zone: delayed alert only, no digest", async () => {
    const r = await runWorkSweep(db, { now: NOW, send, base: "https://shakilxvs.com" });
    expect(r.delayed).toMatchObject({ claimed: 1, emails: 1 });
    expect(r.digest.runs).toEqual([]);
    expect(sent.map((m) => m.template)).toEqual(["work-task-update"]);
    expect(sent[0]).toMatchObject({ to: "ops@example.com", props: { event: "Task delayed", taskTitle: "Late one" } });
    const sys = await db.select().from(workActivityLog).where(eq(workActivityLog.eventType, "task_delayed"));
    expect(sys).toEqual([expect.objectContaining({ actorUsername: "taskxvs-system", actorId: null, entityId: lateId })]);
  });

  it("the delayed alert is claimed once", async () => {
    const r = await runWorkSweep(db, { now: NOW, send, base: "https://shakilxvs.com" });
    expect(r.delayed).toMatchObject({ due: 0, claimed: 0 });
    expect(sent).toHaveLength(1);
  });

  it("after 09:00: one digest per (date, days before), archived businesses and done tasks skipped", async () => {
    const at = new Date("2026-12-22T15:00:00Z"); // 10:00 New York
    const r = await runWorkSweep(db, { now: at, send, base: "https://shakilxvs.com" });
    expect(r.digest.runs).toEqual([
      { daysBefore: 7, tasks: 1, status: "sent" },
      { daysBefore: 2, tasks: 1, status: "sent" },
      { daysBefore: 1, tasks: 0, status: "nothing-due" },
    ]);
    const digests = sent.filter((m) => m.template === "work-deadline-digest");
    expect(digests.map((d) => d.idempotencyKey)).toEqual(["taskxvs-deadline-2026-12-22-7d", "taskxvs-deadline-2026-12-22-2d"]);
    expect(JSON.stringify(digests[1].props)).not.toContain("Archived biz task");
    expect(JSON.stringify(digests[1].props)).not.toContain("Done already");
    const again = await runWorkSweep(db, { now: new Date("2026-12-22T20:00:00Z"), send, base: "https://shakilxvs.com" });
    expect(again.digest.runs.map((x) => x.status)).toEqual(["already-sent", "already-sent", "nothing-due"]);
    expect(sent.filter((m) => m.template === "work-deadline-digest")).toHaveLength(2);
    expect((await db.select().from(workReminderRuns)).every((x) => x.status === "sent" && x.providerId)).toBe(true);
  });

  it("a failed digest is retried on the next sweep; dry run sends nothing", async () => {
    const at = new Date("2026-12-23T15:00:00Z"); // next day, 10:00 New York: the 1-day digest for the 24th
    const boom = async () => {
      throw Object.assign(new Error("x"), { code: "provider_down" });
    };
    const r1 = await runWorkSweep(db, { now: at, send: boom, base: "https://shakilxvs.com" });
    expect(r1.digest.runs.find((x) => x.daysBefore === 1)?.status).toBe("failed");
    const dry = await runWorkSweep(db, { now: at, send, base: "https://shakilxvs.com", dryRun: true });
    expect(dry.digest.runs.find((x) => x.daysBefore === 1)?.status).toBe("would-send");
    const before = sent.length;
    const r2 = await runWorkSweep(db, { now: at, send, base: "https://shakilxvs.com" });
    expect(r2.digest.runs.find((x) => x.daysBefore === 1)?.status).toBe("sent");
    expect(sent.length).toBe(before + 1);
  });

  it("moving a deadline forward re-arms the delayed alert", async () => {
    await updateTask(ownerA, lateId, task({ title: "Late one", deadline: "2026-12-25" }), NOW);
    const [t] = await db.select().from(workTasks).where(eq(workTasks.id, lateId));
    expect(t.delayedNotifiedAt).toBeNull();
  });
});
