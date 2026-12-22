import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Unsubscribe links carry the address HMAC and domain, never the address, signed with a key
 * derived for this purpose only. They don't expire: an unsubscribe link must keep working.
 *
 *   v1.<64 hex hash>.<domain>.<base64url signature>
 */

const PREFIX = "v1";

function unsubscribeKey(secret: string) {
  return createHmac("sha256", secret).update("shakilxvs/email/unsubscribe/v1").digest();
}

function sign(secret: string, payload: string) {
  return createHmac("sha256", unsubscribeKey(secret)).update(payload).digest("base64url");
}

const DOMAIN_RE = /^[a-z0-9.-]{1,253}$/;

export function createUnsubscribeToken(addressHash: string, domain: string, secret: string): string {
  if (!/^[0-9a-f]{64}$/.test(addressHash)) throw new Error("Invalid address hash");
  const d = DOMAIN_RE.test(domain) ? domain : "unknown";
  const payload = `${PREFIX}.${addressHash}.${d}`;
  return `${payload}.${sign(secret, payload)}`;
}

/** The hash and domain when the token is genuine; null for anything else. Constant-time compare. */
export function verifyUnsubscribeToken(token: string | null | undefined, secret: string): { addressHash: string; domain: string } | null {
  if (!token || token.length > 400) return null;
  const m = token.match(/^(v1)\.([0-9a-f]{64})\.([a-z0-9.-]{1,253})\.([A-Za-z0-9_-]{43})$/);
  if (!m) return null;
  const payload = `${m[1]}.${m[2]}.${m[3]}`;
  const expected = Buffer.from(sign(secret, payload));
  const given = Buffer.from(m[4]);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return { addressHash: m[2], domain: m[3] };
}

/** Random single-use token for double opt-in; only its sha256 is stored. */
export function createConfirmToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashConfirmToken(token) };
}

export function hashConfirmToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** A test email may only go to an address on ADMIN_EMAILS (case-insensitive). */
export function testRecipient(requested: string, adminEmails: readonly string[]): string | null {
  const want = requested.trim().toLowerCase();
  return adminEmails.some((a) => a.trim().toLowerCase() === want) ? want : null;
}
