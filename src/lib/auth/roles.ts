import type { Role } from "@/lib/db/schema/public";

export type { Role };

/** Absolute session lifetime: 7 days, even with activity (idle expiry is 12h, see auth config). */
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isAllowListedAdmin(email: string, adminEmails: readonly string[]) {
  return adminEmails.includes(normalizeEmail(email));
}

export type AccessInput = {
  required: Role;
  user: { email: string; twoFactorEnabled?: boolean | null };
  session: { createdAt: Date | string };
  roles: readonly Role[];
  adminEmails: readonly string[];
  now?: number;
};

export type AccessDecision =
  | { ok: true; via: Role }
  | { ok: false; reason: "session-too-old" | "forbidden" | "two-factor-required" };

/**
 * Pure access rule, shared by every guard:
 * - `admin` needs the admin role AND an allow-listed email AND TOTP 2FA enabled.
 * - `team` / `client` need that role. A full admin may enter every area.
 * - Sessions older than 7 days are refused regardless of activity.
 */
export function evaluateAccess(input: AccessInput): AccessDecision {
  const now = input.now ?? Date.now();
  if (now - new Date(input.session.createdAt).getTime() > SESSION_MAX_AGE_MS) {
    return { ok: false, reason: "session-too-old" };
  }

  const adminRole = input.roles.includes("admin") && isAllowListedAdmin(input.user.email, input.adminEmails);

  if (input.required === "admin") {
    if (!adminRole) return { ok: false, reason: "forbidden" };
    if (!input.user.twoFactorEnabled) return { ok: false, reason: "two-factor-required" };
    return { ok: true, via: "admin" };
  }

  if (input.roles.includes(input.required)) return { ok: true, via: input.required };
  if (adminRole) {
    return input.user.twoFactorEnabled ? { ok: true, via: "admin" } : { ok: false, reason: "two-factor-required" };
  }
  return { ok: false, reason: "forbidden" };
}

/** Only same-site relative paths are allowed as post-login redirects (no open redirects). */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  // Browsers drop tabs and line breaks and read a backslash as "/": "/<tab>/evil.example" would leave the site.
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  return next;
}
