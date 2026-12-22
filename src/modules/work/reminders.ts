import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { workBusinesses, workReminderRuns, workTasks } from "@/lib/db/schema";
import type { SendEmailInput } from "@/modules/email/send";
import { PRIORITY_LABELS, REMINDER_DAYS, STATUS_LABELS, WORK_ZONE } from "./constants";
import { fmtDay } from "@/lib/format";
import { addDays, todayIn, zonedParts } from "./dates";
import { businessTaskEmails, ownerLink } from "./notify";
import { recordSystemActivity, overdueWhere } from "./service";
import { getOwnerPrefs, type OwnerPrefs } from "./settings";

/**
 * XVSTask's two background checks, ported. XVSTask ran them every 5 minutes; here they run from
 * the daily cron and, for a finer cadence, from the signed /api/work/cron endpoint. Both are
 * safe to run as often as you like:
 *
 * - Delayed tasks: an open task whose deadline (Dhaka date) has passed is claimed once with an
 *   atomic `UPDATE … WHERE delayed_notified_at IS NULL`, gets a system history row, and its
 *   business gets the "Task delayed" email. Editing the deadline re-arms it (service.updateTask).
 * - Owner digest: after 09:00 in the owner's zone, one email per (local date, 7/2/1 days) lists
 *   open tasks due that many days ahead, skipping archived businesses. `reminder_runs` keys each
 *   run (`taskxvs-deadline-<date>-<n>d`), so a digest is sent once and a failed one is retried.
 */

export type SweepSend = (input: SendEmailInput) => Promise<{ status: string; id?: string | null } | unknown>;
export type SweepOptions = { now?: Date; dryRun?: boolean; send: SweepSend; base: string };

export type SweepResult = {
  delayed: { due: number; claimed: number; emails: number };
  digest: { enabled: boolean; localDate: string | null; hour: number | null; runs: Array<{ daysBefore: number; tasks: number; status: string }> };
  dryRun: boolean;
};

const STALE_SENDING_MS = 10 * 60 * 1000;

export const runKey = (localDate: string, daysBefore: number) => `taskxvs-deadline-${localDate}-${daysBefore}d`;

/** Whether the digest should run now (owner zone, at or after 09:00) and for which local date. */
export function digestWindow(prefs: OwnerPrefs, now: Date): { due: boolean; date: string; hour: number } {
  const { date, hour } = zonedParts(now, prefs.timezone);
  return { due: prefs.deadlineRemindersEnabled && Boolean(prefs.activityEmail) && hour >= 9, date, hour };
}

export async function runWorkSweep(db: Db, opts: SweepOptions): Promise<SweepResult> {
  const now = opts.now ?? new Date();
  const dryRun = Boolean(opts.dryRun);
  const delayed = await delayedSweep(db, now, dryRun, opts);
  const digest = await digestSweep(db, now, dryRun, opts);
  return { delayed, digest, dryRun };
}

async function delayedSweep(db: Db, now: Date, dryRun: boolean, opts: SweepOptions) {
  const today = todayIn(WORK_ZONE, now);
  const due = await db
    .select({ task: workTasks, business: workBusinesses })
    .from(workTasks)
    .innerJoin(workBusinesses, eq(workBusinesses.id, workTasks.businessId))
    .where(overdueWhere(today))
    .orderBy(asc(workTasks.deadline));
  let claimed = 0;
  let emails = 0;
  if (dryRun) return { due: due.length, claimed: 0, emails: due.reduce((n, r) => n + businessTaskEmails(r.business, r.task, "Task delayed", opts.base).length, 0) };
  for (const { task, business } of due) {
    const [won] = await db
      .update(workTasks)
      .set({ delayedNotifiedAt: now })
      .where(and(eq(workTasks.id, task.id), isNull(workTasks.delayedNotifiedAt), ne(workTasks.status, "done")))
      .returning();
    if (!won) continue;
    claimed++;
    await recordSystemActivity(db, {
      eventType: "task_delayed",
      entityType: "task",
      entityId: task.id,
      businessId: task.businessId,
      title: `Task delayed: ${task.title}`,
      details: { deadline: task.deadline, status: task.status },
    });
    for (const mail of businessTaskEmails(business, won, "Task delayed", opts.base)) {
      try {
        await opts.send(mail);
        emails++;
      } catch {
        console.error(JSON.stringify({ event: "work.delayed_email_failed" }));
      }
    }
  }
  return { due: due.length, claimed, emails };
}

async function digestSweep(db: Db, now: Date, dryRun: boolean, opts: SweepOptions): Promise<SweepResult["digest"]> {
  const prefs = await getOwnerPrefs(db);
  const win = digestWindow(prefs, now);
  const out: SweepResult["digest"] = { enabled: prefs.deadlineRemindersEnabled && Boolean(prefs.activityEmail), localDate: win.date, hour: win.hour, runs: [] };
  if (!win.due) return out;
  for (const daysBefore of REMINDER_DAYS) {
    out.runs.push({ daysBefore, ...(await digestRun(db, prefs, win.date, daysBefore, now, dryRun, opts)) });
  }
  return out;
}

export async function digestTasks(db: Db, dueDate: string) {
  return db
    .select({ title: workTasks.title, status: workTasks.status, priority: workTasks.priority, businessName: workBusinesses.name })
    .from(workTasks)
    .innerJoin(workBusinesses, eq(workBusinesses.id, workTasks.businessId))
    .where(and(ne(workTasks.status, "done"), eq(workTasks.deadline, dueDate), isNull(workBusinesses.archivedAt)))
    .orderBy(sql`lower(${workBusinesses.name})`, sql`lower(${workTasks.title})`, asc(workTasks.createdAt));
}

export function digestEmail(prefs: OwnerPrefs, rows: Awaited<ReturnType<typeof digestTasks>>, daysBefore: number, dueDate: string, base: string, key: string): SendEmailInput {
  const groups = new Map<string, Array<{ title: string; status: string; priority: string }>>();
  for (const r of rows) {
    const list = groups.get(r.businessName) ?? [];
    list.push({ title: r.title, status: STATUS_LABELS[r.status], priority: PRIORITY_LABELS[r.priority] });
    groups.set(r.businessName, list);
  }
  return {
    template: "work-deadline-digest",
    to: prefs.activityEmail,
    props: { daysBefore, dueDate: fmtDay(dueDate), groups: [...groups].map(([businessName, tasks]) => ({ businessName, tasks })), timezone: prefs.timezone, url: ownerLink(base) },
    tags: { area: "work", event: "deadline_digest" },
    idempotencyKey: key,
  };
}

async function digestRun(db: Db, prefs: OwnerPrefs, localDate: string, daysBefore: number, now: Date, dryRun: boolean, opts: SweepOptions): Promise<{ tasks: number; status: string }> {
  const key = runKey(localDate, daysBefore);
  const [prior] = await db.select().from(workReminderRuns).where(eq(workReminderRuns.runKey, key)).limit(1);
  if (prior?.status === "sent") return { tasks: prior.taskCount, status: "already-sent" };
  const dueDate = addDays(localDate, daysBefore);
  const rows = await digestTasks(db, dueDate);
  if (!rows.length) return { tasks: 0, status: "nothing-due" };
  if (dryRun) return { tasks: rows.length, status: "would-send" };
  const mail = digestEmail(prefs, rows, daysBefore, dueDate, opts.base, key);
  // Claim the run: a row that is sent, or being sent by another run right now, is left alone.
  const staleBefore = new Date(now.getTime() - STALE_SENDING_MS);
  const [claim] = await db
    .insert(workReminderRuns)
    .values({ runKey: key, localDate, daysBefore, recipientEmail: prefs.activityEmail, status: "sending", taskCount: rows.length, emailPayload: mail.props, updatedAt: now })
    .onConflictDoUpdate({
      target: workReminderRuns.runKey,
      set: { status: "sending", recipientEmail: prefs.activityEmail, taskCount: rows.length, emailPayload: mail.props, errorMessage: null, updatedAt: now },
      setWhere: sql`${workReminderRuns.status} <> 'sent' and (${workReminderRuns.status} <> 'sending' or ${workReminderRuns.updatedAt} < ${staleBefore})`,
    })
    .returning({ key: workReminderRuns.runKey });
  if (!claim) return { tasks: rows.length, status: "in-progress" };
  try {
    const res = (await opts.send(mail)) as { status?: string; id?: string | null } | undefined;
    const status = res?.status === "skipped" ? "skipped" : "sent";
    await db
      .update(workReminderRuns)
      .set({ status, providerId: res?.id ?? null, sentAt: status === "sent" ? now : null, updatedAt: now })
      .where(eq(workReminderRuns.runKey, key));
    return { tasks: rows.length, status };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? "send_failed";
    await db.update(workReminderRuns).set({ status: "failed", errorMessage: String(code).slice(0, 200), updatedAt: now }).where(eq(workReminderRuns.runKey, key));
    console.error(JSON.stringify({ event: "work.digest_failed", daysBefore }));
    return { tasks: rows.length, status: "failed" };
  }
}
