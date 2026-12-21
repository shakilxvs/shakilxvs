import "server-only";

export type RateLimitResult = { ok: boolean; remaining: number; retryAfterSec: number };

type Bucket = { count: number; start: number };
const memory = new Map<string, Bucket>();

/**
 * Fixed-window limiter in process memory. Good enough for previews and as a fallback:
 * Vercel keeps warm instances, so a burst from one IP hits the same counter most of the time.
 * TODO(Phase 5): switch to the Postgres `rate_limits` table once DATABASE_URL is set,
 * so the limit holds across instances.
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
  return { ok, remaining: Math.max(0, limit - b.count), retryAfterSec: ok ? 0 : Math.ceil((b.start + windowMs - now) / 1000) };
}

function prune(now: number, windowMs: number) {
  for (const [k, b] of memory) if (now - b.start >= windowMs) memory.delete(k);
}

/** Test helper. */
export function resetRateLimits() {
  memory.clear();
}
