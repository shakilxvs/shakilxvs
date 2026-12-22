import { and, asc, count, desc, eq, gte, isNotNull, lt, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { emailLog, emailQueue, EMAIL_STATUSES, type EmailStatus } from "./schema";
import { DAILY_LIMIT, MONTHLY_LIMIT, monthStart } from "./send";

/** Read side of the email center: the log with filters, usage against the caps, queue state. */

const DAY_MS = 24 * 60 * 60 * 1000;

export type ActivityFilter = { template?: string; status?: EmailStatus; from?: string; to?: string; page?: number };

export const PAGE_SIZE = 50;

export function isEmailStatus(v: string): v is EmailStatus {
  return (EMAIL_STATUSES as readonly string[]).includes(v);
}

/** Accepts YYYY-MM-DD only; the day is read in Asia/Dhaka (UTC+6, no DST). */
export function dhakaDayStart(day: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(`${day}T00:00:00+06:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function listActivity(db: Db, f: ActivityFilter) {
  const where: SQL[] = [];
  if (f.template) where.push(eq(emailLog.template, f.template));
  if (f.status) where.push(eq(emailLog.status, f.status));
  const from = f.from ? dhakaDayStart(f.from) : null;
  const to = f.to ? dhakaDayStart(f.to) : null;
  if (from) where.push(gte(emailLog.createdAt, from));
  if (to) where.push(lt(emailLog.createdAt, new Date(to.getTime() + DAY_MS)));
  const page = Math.max(1, f.page ?? 1);
  const rows = await db
    .select({
      id: emailLog.id,
      template: emailLog.template,
      category: emailLog.category,
      toDomain: emailLog.toDomain,
      status: emailLog.status,
      providerMessageId: emailLog.providerMessageId,
      tags: emailLog.tags,
      events: emailLog.events,
      error: emailLog.error,
      createdAt: emailLog.createdAt,
      sentAt: emailLog.sentAt,
    })
    .from(emailLog)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(emailLog.createdAt))
    .limit(PAGE_SIZE + 1)
    .offset((page - 1) * PAGE_SIZE);
  return { rows: rows.slice(0, PAGE_SIZE), more: rows.length > PAGE_SIZE, page };
}

export async function usage(db: Db, now = new Date()) {
  const sentSince = async (since: Date) => {
    const [r] = await db
      .select({ n: count() })
      .from(emailLog)
      .where(and(isNotNull(emailLog.sentAt), gte(emailLog.sentAt, since)));
    return Number(r?.n ?? 0);
  };
  const [today, month] = await Promise.all([sentSince(new Date(now.getTime() - DAY_MS)), sentSince(monthStart(now))]);
  return { today, month, dailyLimit: DAILY_LIMIT, monthlyLimit: MONTHLY_LIMIT };
}

/** Sends in the last 24 hours, per template (the prototype's "by template" bars). */
export async function usageByTemplate(db: Db, now = new Date()) {
  const rows = await db
    .select({ template: emailLog.template, n: sql<number>`count(*)::int` })
    .from(emailLog)
    .where(and(isNotNull(emailLog.sentAt), gte(emailLog.sentAt, new Date(now.getTime() - DAY_MS))))
    .groupBy(emailLog.template)
    .orderBy(desc(sql`count(*)`));
  return rows.map((r) => ({ template: r.template, n: Number(r.n) }));
}

export async function queueStatus(db: Db) {
  const [agg] = await db
    .select({
      n: count(),
      oldest: sql<Date | null>`min(${emailQueue.createdAt})`,
      retrying: sql<number>`count(*) filter (where ${emailQueue.attempts} > 0)::int`,
      broadcast: sql<number>`count(*) filter (where ${emailQueue.payload}->'tags'->>'broadcast' is not null)::int`,
    })
    .from(emailQueue);
  const items = await db
    .select({ id: emailQueue.id, template: emailQueue.template, attempts: emailQueue.attempts, lastError: emailQueue.lastError, createdAt: emailQueue.createdAt })
    .from(emailQueue)
    .orderBy(asc(emailQueue.createdAt))
    .limit(10);
  const oldest = agg?.oldest ? new Date(agg.oldest) : null;
  return { total: Number(agg?.n ?? 0), retrying: Number(agg?.retrying ?? 0), broadcast: Number(agg?.broadcast ?? 0), oldest, items };
}

export async function templatesInLog(db: Db): Promise<string[]> {
  const rows = await db.selectDistinct({ t: emailLog.template }).from(emailLog).orderBy(asc(emailLog.template));
  return rows.map((r) => r.t);
}
