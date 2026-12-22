import { createHash, randomBytes } from "node:crypto";

/** Invites expire 72 hours after they are sent (docs/SECURITY-PLAN.md). */
export const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

/** A new invite token: 32 random bytes, base64url. Only its hash is stored. */
export function newInviteToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashInviteToken(token) };
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Cheap shape check before any database read. */
export function looksLikeToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

export type InviteState = "open" | "accepted" | "revoked" | "expired";

/** Where an invite stands. Revoked wins over accepted wins over expired. */
export function inviteState(i: { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date }, now = new Date()): InviteState {
  if (i.revokedAt) return "revoked";
  if (i.acceptedAt) return "accepted";
  if (i.expiresAt.getTime() <= now.getTime()) return "expired";
  return "open";
}
