import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { audit } from "@/modules/audit";
import { AUDIENCES, isAudienceKey, resolveAudiences, type AudienceKey } from "./audiences";
import { broadcasts, emailLog, emailQueue, type EmailStatus } from "./schema";
import type { EmailSender } from "./send";
import { createUnsubscribeToken } from "./tokens";

/**
 * Broadcasts: an announcement to opted-in audiences, throttled through the queue.
 * Sending never mails anyone directly: each recipient becomes a queued email (tag
 * broadcast=<id>) and the drain sends at most BROADCAST_DAILY_LIMIT of them a day.
 */

export type Actor = { db: Db; actorId: string; ip?: string | null; userAgent?: string | null };

export class BroadcastError extends Error {}

export type BroadcastInput = {
  subject: string;
  preview: string;
  bodyMarkdown: string;
  ctaLabel: string;
  ctaUrl: string;
  audiences: AudienceKey[];
};

const log = (a: Actor, action: string, entityId: string, diff?: unknown) =>
  audit(a.db, { actorId: a.actorId, action, entity: "broadcast", entityId, diff, ip: a.ip ?? null, userAgent: a.userAgent ?? null });

export async function saveBroadcastDraft(a: Actor, id: string | undefined, input: BroadcastInput): Promise<string> {
  if (id) {
    const [row] = await a.db
      .update(broadcasts)
      .set({ ...input })
      .where(and(eq(broadcasts.id, id), eq(broadcasts.status, "draft")))
      .returning({ id: broadcasts.id });
    if (!row) throw new BroadcastError("Only drafts can be edited. This broadcast was already sent or cancelled.");
    await log(a, "broadcast.update", id, { subject: input.subject, audiences: input.audiences });
    return id;
  }
  const [row] = await a.db
    .insert(broadcasts)
    .values({ ...input, createdBy: a.actorId })
    .returning({ id: broadcasts.id });
  await log(a, "broadcast.create", row.id, { subject: input.subject, audiences: input.audiences });
  return row.id;
}

export async function getBroadcast(db: Db, id: string) {
  const [row] = await db.select().from(broadcasts).where(eq(broadcasts.id, id));
  return row;
}

export async function listBroadcasts(db: Db) {
  return db.select().from(broadcasts).orderBy(desc(broadcasts.createdAt)).limit(100);
}

/** Delivery counts per status from the log rows tagged with this broadcast. */
export async function broadcastStats(db: Db, ids: string[]): Promise<Map<string, Partial<Record<EmailStatus, number>>>> {
  const out = new Map<string, Partial<Record<EmailStatus, number>>>();
  if (!ids.length) return out;
  const rows = await db
    .select({ b: sql<string>`${emailLog.tags}->>'broadcast'`, status: emailLog.status, n: sql<number>`count(*)::int` })
    .from(emailLog)
    .where(sql`${emailLog.tags}->>'broadcast' in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`)
    .groupBy(sql`${emailLog.tags}->>'broadcast'`, emailLog.status);
  for (const r of rows) {
    const m = out.get(r.b) ?? {};
    m[r.status] = Number(r.n);
    out.set(r.b, m);
  }
  return out;
}

/** Recipients the broadcast would reach right now (preview count before sending). */
export async function previewAudience(db: Db, audiences: string[], key: string) {
  const keys = audiences.filter(isAudienceKey);
  const r = await resolveAudiences(db, keys, key);
  const byAudience: Partial<Record<AudienceKey, number>> = {};
  for (const x of r.recipients) byAudience[x.audience] = (byAudience[x.audience] ?? 0) + 1;
  return { total: r.recipients.length, suppressed: r.suppressed, duplicates: r.duplicates, byAudience };
}

/**
 * Queues the broadcast: claims the draft (so a double click can't queue it twice), resolves
 * the consented audience, then enqueues one email per recipient with their own unsubscribe link.
 */
export async function queueBroadcast(
  a: Actor,
  id: string,
  deps: { sender: Pick<EmailSender, "enqueue">; secret: string; origin: string; replyTo: string },
): Promise<{ queued: number; skipped: number }> {
  const [claimed] = await a.db
    .update(broadcasts)
    .set({ status: "queued", queuedBy: a.actorId, queuedAt: new Date() })
    .where(and(eq(broadcasts.id, id), eq(broadcasts.status, "draft")))
    .returning();
  if (!claimed) throw new BroadcastError("This broadcast was already sent or cancelled.");

  const keys = claimed.audiences.filter(isAudienceKey);
  const { recipients, suppressed, duplicates } = await resolveAudiences(a.db, keys, deps.secret);
  let queued = 0;
  let skipped = 0;
  for (const r of recipients) {
    const token = createUnsubscribeToken(r.hash, r.email.slice(r.email.lastIndexOf("@") + 1), deps.secret);
    const unsubscribeUrl = `${deps.origin}/unsubscribe?t=${token}`;
    const oneClick = `${deps.origin}/api/email/unsubscribe?t=${token}`;
    const outcome = await deps.sender.enqueue({
      template: "announcement",
      to: r.email,
      props: {
        heading: claimed.subject,
        preview: claimed.preview || claimed.subject,
        markdown: claimed.bodyMarkdown,
        cta: claimed.ctaLabel && claimed.ctaUrl ? { label: claimed.ctaLabel, url: claimed.ctaUrl } : undefined,
        audienceNote: AUDIENCES[r.audience].footer,
        unsubscribeUrl,
      },
      replyTo: deps.replyTo,
      tags: { broadcast: claimed.id, kind: "broadcast" },
      idempotencyKey: `broadcast/${claimed.id}/${r.hash.slice(0, 40)}`,
      headers: {
        "List-Unsubscribe": `<${oneClick}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    if (outcome === "queued") queued++;
    else skipped++;
  }
  await a.db.update(broadcasts).set({ recipientCount: queued }).where(eq(broadcasts.id, id));
  await log(a, "broadcast.queue", id, { audiences: keys, queued, skipped, suppressed, duplicates });
  return { queued, skipped: skipped + suppressed };
}

/** Stops what hasn't gone yet: removes its queued emails (their log rows say "cancelled"). */
export async function cancelBroadcast(a: Actor, id: string): Promise<number> {
  const b = await getBroadcast(a.db, id);
  if (!b) throw new BroadcastError("Broadcast not found.");
  if (b.status === "cancelled") throw new BroadcastError("Already cancelled.");
  const removed = await a.db.transaction(async (tx) => {
    const rows = await tx
      .delete(emailQueue)
      .where(sql`${emailQueue.payload}->'tags'->>'broadcast' = ${id}`)
      .returning({ logId: emailQueue.logId });
    for (const r of rows) {
      await tx.update(emailLog).set({ status: "skipped", error: "cancelled" }).where(eq(emailLog.id, r.logId));
    }
    await tx.update(broadcasts).set({ status: "cancelled" }).where(eq(broadcasts.id, id));
    return rows.length;
  });
  await log(a, "broadcast.cancel", id, { removed });
  return removed;
}
