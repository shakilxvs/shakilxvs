import { createHash, createHmac, randomBytes } from "node:crypto";

/**
 * Personal review links (/review/<token>). Each is for one client, random, single-use,
 * revocable, and expires 60 days after it is sent. A reminder resends the same link and doesn't
 * extend it. Pure: no database, so the rules are unit-tested on their own.
 *
 * The token is an HMAC of the request id and a random salt under a key derived from the app
 * secret for this purpose only. Only its sha256 is stored, so a copy of the database can't open
 * a link, while the owner can still copy an open link from the client's record.
 */

export const REVIEW_TTL_DAYS = 60;
export const REVIEW_TTL_MS = REVIEW_TTL_DAYS * 24 * 60 * 60 * 1000;

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

function reviewKey(secret: string) {
  return createHmac("sha256", secret).update("shakilxvs/reviews/link/v1").digest();
}

/** A fresh salt for a new request: 16 random bytes, base64url. */
export function newReviewSalt(): string {
  return randomBytes(16).toString("base64url");
}

/** The link token for a request: the same id, salt and secret always give the same token. */
export function reviewToken(secret: string, id: string, salt: string): string {
  if (!secret) throw new Error("A secret is required for review links.");
  return createHmac("sha256", reviewKey(secret)).update(`${id}.${salt}`).digest("base64url");
}

export function hashReviewToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Cheap shape check before any database read. */
export function looksLikeReviewToken(token: unknown): token is string {
  return typeof token === "string" && TOKEN_RE.test(token);
}

export type ReviewState = "open" | "submitted" | "revoked" | "expired";

type Dates = { submittedAt: Date | null; revokedAt: Date | null; expiresAt: Date };

/** Where a request stands. Submitted wins over revoked wins over expired; only "open" works. */
export function reviewState(r: Dates, now = new Date()): ReviewState {
  if (r.submittedAt) return "submitted";
  if (r.revokedAt) return "revoked";
  if (r.expiresAt.getTime() <= now.getTime()) return "expired";
  return "open";
}

export function reviewExpiry(now = new Date()): Date {
  return new Date(now.getTime() + REVIEW_TTL_MS);
}

/** The public link for a token. */
export function reviewUrl(base: string, token: string): string {
  return `${base.replace(/\/+$/, "")}/review/${token}`;
}
