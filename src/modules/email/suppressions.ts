import { desc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { hashRecipient, normalizeAddress, recipientDomain } from "./privacy";
import { emailSuppressions, SUPPRESSION_REASONS, type SuppressionReason } from "./schema";

/**
 * email_suppressions: who must not be emailed. Rows hold the address HMAC (same key as
 * email_log), the domain and a masked hint, never the address itself.
 */

/** "nadia@example.com" → "n•••@example.com". Enough to recognise, not to read back. */
export function maskAddress(address: string): string {
  const a = normalizeAddress(address);
  const at = a.lastIndexOf("@");
  if (at < 1) return "•••";
  return `${a[0]}•••@${a.slice(at + 1)}`;
}

/** Stronger reasons win when an address is suppressed twice (a complaint beats an unsubscribe). */
const STRENGTH: Record<SuppressionReason, number> = { unsubscribed: 0, manual: 1, bounced: 2, complained: 3 };

export function strongerReason(a: SuppressionReason, b: SuppressionReason): SuppressionReason {
  return STRENGTH[b] > STRENGTH[a] ? b : a;
}

export async function lookupSuppression(db: Db, addressHash: string): Promise<SuppressionReason | null> {
  const [row] = await db
    .select({ reason: emailSuppressions.reason })
    .from(emailSuppressions)
    .where(eq(emailSuppressions.addressHash, addressHash))
    .limit(1);
  return row?.reason ?? null;
}

/** Hashes of the given addresses that are suppressed, with the reason. */
export async function suppressedHashes(db: Db, hashes: string[]): Promise<Map<string, SuppressionReason>> {
  if (!hashes.length) return new Map();
  const rows = await db
    .select({ h: emailSuppressions.addressHash, r: emailSuppressions.reason })
    .from(emailSuppressions)
    .where(inArray(emailSuppressions.addressHash, hashes));
  return new Map(rows.map((r) => [r.h, r.r]));
}

/**
 * Adds (or strengthens) a suppression. Returns the row id. A weaker reason never overwrites a
 * stronger one, so a later unsubscribe doesn't hide an earlier complaint.
 */
export async function suppressAddress(
  db: Db,
  key: string,
  input: { address: string; reason: SuppressionReason; note?: string; createdBy?: string | null },
): Promise<{ id: string; created: boolean }> {
  const addressHash = hashRecipient(input.address, key);
  return suppressHash(db, {
    addressHash,
    domain: recipientDomain(input.address),
    hint: maskAddress(input.address),
    reason: input.reason,
    note: input.note,
    createdBy: input.createdBy,
  });
}

/** Same as suppressAddress when only the hash is known (unsubscribe links carry no address). */
export async function suppressHash(
  db: Db,
  input: { addressHash: string; domain: string; hint: string; reason: SuppressionReason; note?: string; createdBy?: string | null },
): Promise<{ id: string; created: boolean }> {
  const note = (input.note ?? "").slice(0, 200);
  const [existing] = await db
    .select({ id: emailSuppressions.id, reason: emailSuppressions.reason })
    .from(emailSuppressions)
    .where(eq(emailSuppressions.addressHash, input.addressHash))
    .limit(1);
  if (existing) {
    const reason = strongerReason(existing.reason, input.reason);
    if (reason !== existing.reason) {
      await db.update(emailSuppressions).set({ reason, note }).where(eq(emailSuppressions.id, existing.id));
    }
    return { id: existing.id, created: false };
  }
  const [row] = await db
    .insert(emailSuppressions)
    .values({ addressHash: input.addressHash, domain: input.domain, hint: input.hint, reason: input.reason, note, createdBy: input.createdBy ?? null })
    .onConflictDoNothing({ target: emailSuppressions.addressHash })
    .returning({ id: emailSuppressions.id });
  if (row) return { id: row.id, created: true };
  // Lost a race with another insert: that row stands.
  const [again] = await db
    .select({ id: emailSuppressions.id })
    .from(emailSuppressions)
    .where(eq(emailSuppressions.addressHash, input.addressHash));
  return { id: again.id, created: false };
}

export async function getSuppression(db: Db, id: string) {
  const [row] = await db
    .select({ id: emailSuppressions.id, reason: emailSuppressions.reason, hint: emailSuppressions.hint })
    .from(emailSuppressions)
    .where(eq(emailSuppressions.id, id));
  return row;
}

export async function removeSuppression(db: Db, id: string) {
  const [row] = await db
    .delete(emailSuppressions)
    .where(eq(emailSuppressions.id, id))
    .returning({ id: emailSuppressions.id, reason: emailSuppressions.reason, hint: emailSuppressions.hint, addressHash: emailSuppressions.addressHash });
  return row;
}

export async function listSuppressions(db: Db, opts: { reason?: SuppressionReason; limit?: number } = {}) {
  const rows = await db
    .select({
      id: emailSuppressions.id,
      hint: emailSuppressions.hint,
      domain: emailSuppressions.domain,
      reason: emailSuppressions.reason,
      note: emailSuppressions.note,
      createdAt: emailSuppressions.createdAt,
      createdBy: emailSuppressions.createdBy,
    })
    .from(emailSuppressions)
    .where(opts.reason ? eq(emailSuppressions.reason, opts.reason) : undefined)
    .orderBy(desc(emailSuppressions.createdAt))
    .limit(opts.limit ?? 200);
  return rows;
}

export async function countSuppressions(db: Db): Promise<Record<SuppressionReason, number>> {
  const rows = await db
    .select({ reason: emailSuppressions.reason, n: sql<number>`count(*)::int` })
    .from(emailSuppressions)
    .groupBy(emailSuppressions.reason);
  const out = Object.fromEntries(SUPPRESSION_REASONS.map((r) => [r, 0])) as Record<SuppressionReason, number>;
  for (const r of rows) out[r.reason] = Number(r.n);
  return out;
}
