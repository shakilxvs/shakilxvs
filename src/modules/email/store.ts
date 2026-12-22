import { randomUUID } from "node:crypto";
import { and, asc, eq, gte, isNotNull, lt, lte, notInArray, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { emailLog, emailQueue, type EmailLogEvent, type EmailQueuePayload, type EmailStatus } from "./schema";

export type NewLogEntry = {
  template: string;
  category: string;
  toHash: string;
  toDomain: string;
  status: EmailStatus;
  idempotencyKey: string;
  tags: Record<string, string>;
  providerMessageId?: string;
  sentAt?: Date;
  error?: string;
  /** To + cc + bcc of this one message. Defaults to 1. */
  recipientCount?: number;
};

export type LogRow = {
  id: string;
  status: EmailStatus;
  providerMessageId: string | null;
  events: EmailLogEvent[];
};

export type QueuedEmail = {
  id: string;
  logId: string;
  template: string;
  toAddress: string;
  payload: EmailQueuePayload;
  attempts: number;
};

/** Persistence for the email module. The Drizzle store is used in the app; the memory store in tests. */
export interface EmailStore {
  /** Latest log row with this key created since `since`, ignoring failed and skipped rows. */
  findActive(idempotencyKey: string, since: Date): Promise<LogRow | undefined>;
  /** Messages handed to Resend since `since` (what counts against the daily cap). */
  countSentSince(since: Date): Promise<number>;
  insertLog(entry: NewLogEntry): Promise<string>;
  markSent(logId: string, providerMessageId: string, sentAt: Date): Promise<void>;
  markFailed(logId: string, error: string): Promise<void>;
  /** Any status change outside sending (suppressed or cancelled while queued). */
  setStatus(logId: string, status: EmailStatus, error?: string): Promise<void>;
  enqueue(item: Omit<QueuedEmail, "id" | "attempts">): Promise<void>;
  /** Oldest queued messages with fewer than `maxAttempts` tries. */
  listQueued(limit: number, maxAttempts: number): Promise<QueuedEmail[]>;
  removeQueued(id: string): Promise<void>;
  recordQueueFailure(id: string, error: string): Promise<void>;
  findByProviderId(providerMessageId: string): Promise<LogRow | undefined>;
  /** Sets the status and appends the event, unless an event with the same id is already there. */
  applyEvent(logId: string, status: EmailStatus, event: EmailLogEvent): Promise<boolean>;
}

const INACTIVE: EmailStatus[] = ["failed", "skipped", "suppressed"];

export function createDbEmailStore(db: Db): EmailStore {
  const logColumns = {
    id: emailLog.id,
    status: emailLog.status,
    providerMessageId: emailLog.providerMessageId,
    events: emailLog.events,
  };
  return {
    async findActive(key, since) {
      const [row] = await db
        .select(logColumns)
        .from(emailLog)
        .where(
          and(eq(emailLog.idempotencyKey, key), gte(emailLog.createdAt, since), notInArray(emailLog.status, INACTIVE)),
        )
        .orderBy(sql`${emailLog.createdAt} desc`)
        .limit(1);
      return row;
    },
    async countSentSince(since) {
      const [row] = await db
        .select({ n: sql<number>`coalesce(sum(${emailLog.recipientCount}), 0)::int` })
        .from(emailLog)
        .where(and(isNotNull(emailLog.sentAt), gte(emailLog.sentAt, since), lte(emailLog.sentAt, sql`now()`)));
      return Number(row?.n ?? 0);
    },
    async insertLog(entry) {
      const [row] = await db.insert(emailLog).values(entry).returning({ id: emailLog.id });
      return row.id;
    },
    async markSent(logId, providerMessageId, sentAt) {
      await db
        .update(emailLog)
        .set({ status: "sent", providerMessageId, sentAt, error: null })
        .where(eq(emailLog.id, logId));
    },
    async markFailed(logId, error) {
      await db.update(emailLog).set({ status: "failed", error }).where(eq(emailLog.id, logId));
    },
    async setStatus(logId, status, error) {
      await db
        .update(emailLog)
        .set({ status, error: error ?? null })
        .where(eq(emailLog.id, logId));
    },
    async enqueue(item) {
      await db.insert(emailQueue).values(item);
    },
    async listQueued(limit, maxAttempts) {
      return db
        .select({
          id: emailQueue.id,
          logId: emailQueue.logId,
          template: emailQueue.template,
          toAddress: emailQueue.toAddress,
          payload: emailQueue.payload,
          attempts: emailQueue.attempts,
        })
        .from(emailQueue)
        .where(lt(emailQueue.attempts, maxAttempts))
        .orderBy(asc(emailQueue.createdAt))
        .limit(limit);
    },
    async removeQueued(id) {
      await db.delete(emailQueue).where(eq(emailQueue.id, id));
    },
    async recordQueueFailure(id, error) {
      await db
        .update(emailQueue)
        .set({ attempts: sql`${emailQueue.attempts} + 1`, lastError: error })
        .where(eq(emailQueue.id, id));
    },
    async findByProviderId(providerMessageId) {
      const [row] = await db.select(logColumns).from(emailLog).where(eq(emailLog.providerMessageId, providerMessageId));
      return row;
    },
    async applyEvent(logId, status, event) {
      // Containment check makes webhook retries (same svix id) a no-op, even when they race.
      const updated = await db
        .update(emailLog)
        .set({
          status,
          lastEventAt: new Date(event.at),
          events: sql`${emailLog.events} || ${JSON.stringify([event])}::jsonb`,
        })
        .where(and(eq(emailLog.id, logId), sql`not (${emailLog.events} @> ${JSON.stringify([{ id: event.id }])}::jsonb)`))
        .returning({ id: emailLog.id });
      return updated.length > 0;
    },
  };
}

type MemoryLog = NewLogEntry & { id: string; createdAt: Date; events: EmailLogEvent[]; providerMessageId?: string };

/** In-process store: unit tests, and the fallback before the email tables are migrated. */
export function createMemoryEmailStore(now: () => Date = () => new Date()) {
  const logs: MemoryLog[] = [];
  const queue: (QueuedEmail & { createdAt: Date })[] = [];
  const toRow = (l: MemoryLog): LogRow => ({
    id: l.id,
    status: l.status,
    providerMessageId: l.providerMessageId ?? null,
    events: l.events,
  });

  const store: EmailStore = {
    async findActive(key, since) {
      const hit = logs
        .filter((l) => l.idempotencyKey === key && l.createdAt >= since && !INACTIVE.includes(l.status))
        .at(-1);
      return hit && toRow(hit);
    },
    async countSentSince(since) {
      const at = now();
      return logs.filter((l) => l.sentAt && l.sentAt >= since && l.sentAt <= at).reduce((n, l) => n + (l.recipientCount ?? 1), 0);
    },
    async insertLog(entry) {
      const id = randomUUID();
      logs.push({ ...entry, id, createdAt: now(), events: [] });
      return id;
    },
    async markSent(logId, providerMessageId, sentAt) {
      const l = logs.find((x) => x.id === logId);
      if (l) Object.assign(l, { status: "sent", providerMessageId, sentAt, error: undefined });
    },
    async markFailed(logId, error) {
      const l = logs.find((x) => x.id === logId);
      if (l) Object.assign(l, { status: "failed", error });
    },
    async setStatus(logId, status, error) {
      const l = logs.find((x) => x.id === logId);
      if (l) Object.assign(l, { status, error });
    },
    async enqueue(item) {
      queue.push({ ...item, id: randomUUID(), attempts: 0, createdAt: now() });
    },
    async listQueued(limit, maxAttempts) {
      return queue.filter((q) => q.attempts < maxAttempts).slice(0, limit).map((q) => ({ ...q }));
    },
    async removeQueued(id) {
      const i = queue.findIndex((q) => q.id === id);
      if (i !== -1) queue.splice(i, 1);
    },
    async recordQueueFailure(id) {
      const q = queue.find((x) => x.id === id);
      if (q) q.attempts += 1;
    },
    async findByProviderId(providerMessageId) {
      const l = logs.find((x) => x.providerMessageId === providerMessageId);
      return l && toRow(l);
    },
    async applyEvent(logId, status, event) {
      const l = logs.find((x) => x.id === logId);
      if (!l || l.events.some((e) => e.id === event.id)) return false;
      l.status = status;
      l.events.push(event);
      return true;
    },
  };
  return { store, logs, queue };
}
