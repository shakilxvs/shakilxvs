import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Optional email check for /pay/<ref>. After the billing email matches, the browser gets an
 * HttpOnly cookie bound to that ref: an HMAC with the app secret and an expiry. The proof
 * endpoint checks the same cookie, so the check can't be skipped by posting directly.
 */

export const ACCESS_TTL_SEC = 2 * 60 * 60;

export const accessCookieName = (ref: string) => `pay_${ref.slice(0, 12)}`;

function mac(secret: string, ref: string, exp: number) {
  return createHmac("sha256", secret).update(`pay-access:${ref}:${exp}`).digest("base64url");
}

export function accessToken(secret: string, ref: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + ACCESS_TTL_SEC;
  return `${exp}.${mac(secret, ref, exp)}`;
}

export function hasAccess(secret: string, ref: string, token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (!Number.isSafeInteger(exp) || exp < Math.floor(now / 1000) || !sig) return false;
  const a = Buffer.from(sig);
  const b = Buffer.from(mac(secret, ref, exp));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Constant-time, case-insensitive email comparison. */
export function sameEmail(a: string, b: string): boolean {
  const h = (s: string) => createHash("sha256").update(s.trim().toLowerCase()).digest();
  return timingSafeEqual(h(a), h(b));
}
