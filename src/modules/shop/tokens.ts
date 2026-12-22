import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Short signed tokens (HMAC-SHA256, base64url) for links we email or redirect to:
 * the order tracker (skip the lookup form) and file downloads. Each purpose has its own
 * key derived from the app secret, so a token for one can never be used for another.
 */
type Purpose = "order" | "download";

function key(secret: string, purpose: Purpose) {
  return createHmac("sha256", secret).update(`shop:${purpose}`).digest();
}

const b64 = (b: Buffer) => b.toString("base64url");

export function signToken(secret: string, purpose: Purpose, subject: string, expiresAt: number): string {
  const body = `${subject}.${Math.floor(expiresAt / 1000).toString(36)}`;
  const mac = createHmac("sha256", key(secret, purpose)).update(body).digest().subarray(0, 18);
  return `${b64(Buffer.from(body))}.${b64(mac)}`;
}

/** The subject when the token is genuine, for this purpose and not expired; else null. */
export function verifyToken(secret: string, purpose: Purpose, token: string, now = Date.now()): string | null {
  const [rawBody, rawMac] = String(token).split(".");
  if (!rawBody || !rawMac || rawBody.length > 200) return null;
  const body = Buffer.from(rawBody, "base64url").toString();
  const expected = createHmac("sha256", key(secret, purpose)).update(body).digest().subarray(0, 18);
  const got = Buffer.from(rawMac, "base64url");
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null;
  const dot = body.lastIndexOf(".");
  const exp = parseInt(body.slice(dot + 1), 36) * 1000;
  if (!Number.isFinite(exp) || exp < now) return null;
  return body.slice(0, dot);
}

const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Public order reference, e.g. SX-7K2P9QXA (no 0/O/1/I/L). */
export function newOrderRef(): string {
  const bytes = randomBytes(8);
  return `SX-${Array.from(bytes, (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join("")}`;
}

/** Digits only, without a leading Bangladesh country code, for comparing phone numbers. */
export function phoneDigits(phone: string): string {
  const d = phone.replace(/\D/g, "");
  return d.startsWith("880") ? `0${d.slice(3)}` : d;
}
