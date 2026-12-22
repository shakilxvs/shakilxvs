import { and, count, desc, eq, gt } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { hashRecipient, normalizeAddress } from "./privacy";
import { emailSuppressions, subscribers, type SubscriberSource, type SubscriberStatus } from "./schema";
import { suppressHash } from "./suppressions";
import { createConfirmToken, hashConfirmToken } from "./tokens";

/**
 * Double opt-in. A sign-up (footer form, the brief form's checkbox, a shop checkout box)
 * creates a pending row and emails a single-use link; only confirmed rows are ever broadcast to.
 */

export const CONFIRM_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Don't send another confirm email to the same pending address within this window. */
const RESEND_AFTER_MS = 10 * 60 * 1000;

export type SubscribeOutcome =
  /** A confirm link should be emailed. */
  | { kind: "confirm"; id: string; token: string }
  /** Already confirmed, or a confirm email went out moments ago: say the same thing, send nothing. */
  | { kind: "noop"; id: string };

export async function requestSubscription(
  db: Db,
  key: string,
  input: { email: string; name?: string; source: SubscriberSource; sourceRef?: string | null },
  now = new Date(),
): Promise<SubscribeOutcome> {
  const email = normalizeAddress(input.email);
  const emailHash = hashRecipient(email, key);
  const name = (input.name ?? "").trim().slice(0, 120);
  const { token, hash } = createConfirmToken();
  const expires = new Date(now.getTime() + CONFIRM_DAYS * DAY_MS);

  const [existing] = await db.select().from(subscribers).where(eq(subscribers.emailHash, emailHash)).limit(1);
  if (existing) {
    if (existing.status === "confirmed") return { kind: "noop", id: existing.id };
    if (existing.status === "pending" && now.getTime() - existing.updatedAt.getTime() < RESEND_AFTER_MS) {
      return { kind: "noop", id: existing.id };
    }
    await db
      .update(subscribers)
      .set({
        status: "pending",
        name: name || existing.name,
        source: existing.status === "unsubscribed" ? input.source : existing.source,
        sourceRef: input.sourceRef ?? existing.sourceRef,
        confirmTokenHash: hash,
        confirmExpiresAt: expires,
        consentAt: now,
        updatedAt: now,
      })
      .where(eq(subscribers.id, existing.id));
    return { kind: "confirm", id: existing.id, token };
  }
  const [row] = await db
    .insert(subscribers)
    .values({ email, emailHash, name, source: input.source, sourceRef: input.sourceRef ?? null, status: "pending", confirmTokenHash: hash, confirmExpiresAt: expires, consentAt: now, createdAt: now, updatedAt: now })
    .onConflictDoNothing({ target: subscribers.emailHash })
    .returning({ id: subscribers.id });
  if (!row) {
    const [again] = await db.select({ id: subscribers.id }).from(subscribers).where(eq(subscribers.emailHash, emailHash));
    return { kind: "noop", id: again.id };
  }
  return { kind: "confirm", id: row.id, token };
}

/**
 * Confirms a pending subscription. Re-subscribing lifts an earlier *unsubscribe* suppression
 * (never a bounce, complaint or manual block).
 */
export async function confirmSubscription(
  db: Db,
  token: string,
  now = new Date(),
): Promise<{ ok: true; id: string; already: boolean } | { ok: false; reason: "invalid" | "expired" }> {
  if (!token || token.length > 100) return { ok: false, reason: "invalid" };
  const tokenHash = hashConfirmToken(token);
  const [row] = await db.select().from(subscribers).where(eq(subscribers.confirmTokenHash, tokenHash)).limit(1);
  if (!row) return { ok: false, reason: "invalid" };
  if (!row.confirmExpiresAt || row.confirmExpiresAt <= now) return { ok: false, reason: "expired" };
  await db.transaction(async (tx) => {
    await tx
      .update(subscribers)
      .set({ status: "confirmed", confirmedAt: now, confirmTokenHash: null, confirmExpiresAt: null, unsubscribedAt: null })
      .where(and(eq(subscribers.id, row.id), eq(subscribers.confirmTokenHash, tokenHash), gt(subscribers.confirmExpiresAt, now)));
    await tx
      .delete(emailSuppressions)
      .where(and(eq(emailSuppressions.addressHash, row.emailHash), eq(emailSuppressions.reason, "unsubscribed")));
  });
  return { ok: true, id: row.id, already: false };
}

/** Unsubscribe from a signed link: suppression (stops broadcasts) plus the subscriber row, if any. */
export async function unsubscribeHash(db: Db, addressHash: string, domain: string, now = new Date()) {
  const [sub] = await db
    .update(subscribers)
    .set({ status: "unsubscribed", unsubscribedAt: now, confirmTokenHash: null, confirmExpiresAt: null })
    .where(eq(subscribers.emailHash, addressHash))
    .returning({ id: subscribers.id });
  const hint = `•••@${domain}`;
  const s = await suppressHash(db, { addressHash, domain, hint, reason: "unsubscribed", note: "unsubscribe link" });
  return { suppressionId: s.id, subscriberId: sub?.id ?? null };
}

export async function listSubscribers(db: Db, opts: { status?: SubscriberStatus; limit?: number } = {}) {
  return db
    .select({
      id: subscribers.id,
      email: subscribers.email,
      name: subscribers.name,
      source: subscribers.source,
      status: subscribers.status,
      consentAt: subscribers.consentAt,
      confirmedAt: subscribers.confirmedAt,
    })
    .from(subscribers)
    .where(opts.status ? eq(subscribers.status, opts.status) : undefined)
    .orderBy(desc(subscribers.createdAt))
    .limit(opts.limit ?? 100);
}

export async function countSubscribers(db: Db) {
  const rows = await db.select({ status: subscribers.status, n: count() }).from(subscribers).groupBy(subscribers.status);
  const out: Record<SubscriberStatus, number> = { pending: 0, confirmed: 0, unsubscribed: 0 };
  for (const r of rows) out[r.status] = Number(r.n);
  return out;
}
