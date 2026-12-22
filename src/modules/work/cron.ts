import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signature for POST /api/work/cron. The caller (a Cloudflare Worker cron, see
 * docs/DEPLOYMENT.md) sends `x-work-timestamp: <unix seconds>` and
 * `x-work-signature: <hex HMAC-SHA256 of "<timestamp>.<raw body>" with WORK_CRON_SECRET>`.
 * Requests older or newer than five minutes are refused, so a captured request can't be replayed later.
 */
export const CRON_WINDOW_SEC = 300;

export function signCron(secret: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export function verifyCron(secret: string, timestamp: string | null, signature: string | null, body: string, now = Date.now()): boolean {
  if (!timestamp || !signature || !/^\d{9,12}$/.test(timestamp) || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > CRON_WINDOW_SEC) return false;
  const want = Buffer.from(signCron(secret, timestamp, body), "hex");
  const got = Buffer.from(signature, "hex");
  return want.length === got.length && timingSafeEqual(want, got);
}
