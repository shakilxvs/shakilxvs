import "server-only";
import { sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { rateLimits } from "@/lib/db/schema";

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
};

type Bucket = { count: number; start: number };
const memory = new Map<string, Bucket>();

/**
 * Fixed-window limiter in process memory. Used for previews without a database and as the
 * fallback when the database limiter fails: Vercel keeps warm instances, so a burst from one
 * IP hits the same counter most of the time. With a database, `rateLimitDb` holds the limit
 * across instances.
 */
export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  const b = memory.get(key);
  if (!b || now - b.start >= windowMs) {
    memory.set(key, { count: 1, start: now });
    if (memory.size > 5000) prune(now, windowMs);
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }
  b.count += 1;
  const ok = b.count <= limit;
  return {
    ok,
    remaining: Math.max(0, limit - b.count),
    retryAfterSec: ok ? 0 : Math.ceil((b.start + windowMs - now) / 1000),
  };
}

function prune(now: number, windowMs: number) {
  for (const [k, b] of memory) if (now - b.start >= windowMs) memory.delete(k);
}

/**
 * Fixed-window limiter on the Postgres `rate_limits` table, shared by every instance.
 * One atomic upsert per call: a new key, or a key whose window has ended, starts a new window
 * (count 1); otherwise the count goes up by one. The `last_request` column holds the start of
 * the current window (ms since epoch), not the time of the latest request.
 *
 * Better Auth shares this table (its keys are ip + path, and for it `last_request` means the
 * time of the latest request). Every key written here therefore starts with `form:`, added
 * when missing, so the two limiters never read or reset each other's rows.
 */
export const DB_KEY_PREFIX = "form:";

export async function rateLimitDb(db: Db, rawKey: string, limit: number, windowMs: number, now = Date.now()): Promise<RateLimitResult> {
  const key = rawKey.startsWith(DB_KEY_PREFIX) ? rawKey : `${DB_KEY_PREFIX}${rawKey}`;
  const windowEnded = sql`${rateLimits.lastRequest} <= ${now - windowMs}::bigint`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${windowEnded} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        lastRequest: sql`CASE WHEN ${windowEnded} THEN ${now}::bigint ELSE ${rateLimits.lastRequest} END`,
      },
    })
    .returning({
      count: rateLimits.count,
      windowStart: rateLimits.lastRequest,
    });
  const count = Number(row.count);
  const windowStart = Number(row.windowStart);
  const ok = count <= limit;
  return {
    ok,
    remaining: Math.max(0, limit - count),
    retryAfterSec: ok ? 0 : Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000)),
  };
}

/** Test helper. */
export function resetRateLimits() {
  memory.clear();
}
