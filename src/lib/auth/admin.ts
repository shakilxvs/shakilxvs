import type { Db } from "@/lib/db/client";
import { roles } from "@/lib/db/schema";
import { audit } from "@/modules/audit";
import type { Auth } from "./config";
import { isAllowListedAdmin, normalizeEmail } from "./roles";

export class AdminGrantError extends Error {}

/**
 * Grants the admin role. The only path to admin (used by the CLI and seeds, never by the UI).
 * - The email must be on ADMIN_EMAILS.
 * - A new user needs a password (12+ chars), unless `passwordless` is set: then the user exists with no
 *   credential and sets a first password through the emailed reset link (preview bootstrap, D-017).
 * - An existing user's password is replaced only if one is given.
 * TOTP is enrolled by the admin at first sign-in (/account/two-factor) and is required for /admin.
 */
export async function grantAdmin(opts: {
  auth: Auth;
  db: Db;
  adminEmails: readonly string[];
  email: string;
  password?: string;
  passwordless?: boolean;
  name?: string;
}): Promise<{ userId: string; created: boolean }> {
  const email = normalizeEmail(opts.email);
  if (!isAllowListedAdmin(email, opts.adminEmails)) {
    throw new AdminGrantError("Email is not on ADMIN_EMAILS; refusing to grant admin.");
  }
  if (opts.password !== undefined && (opts.password.length < 12 || opts.password.length > 128)) {
    throw new AdminGrantError("Password must be 12 to 128 characters.");
  }

  const ctx = await opts.auth.$context;
  const existing = await ctx.internalAdapter.findUserByEmail(email, { includeAccounts: true });
  let userId: string;
  let created = false;

  if (!existing) {
    if (!opts.password && !opts.passwordless) throw new AdminGrantError("A password is required to create a new admin user.");
    const user = await ctx.internalAdapter.createUser({
      email,
      name: opts.name ?? email.split("@")[0],
      emailVerified: true,
    }, { method: "admin" });
    if (opts.password) {
      await ctx.internalAdapter.linkAccount({
        userId: user.id,
        providerId: "credential",
        accountId: user.id,
        password: await ctx.password.hash(opts.password),
      });
    }
    userId = user.id;
    created = true;
  } else {
    userId = existing.user.id;
    if (opts.password) {
      const hash = await ctx.password.hash(opts.password);
      const credential = existing.accounts.find((a) => a.providerId === "credential");
      if (credential) await ctx.internalAdapter.updatePassword(userId, hash);
      else await ctx.internalAdapter.linkAccount({ userId, providerId: "credential", accountId: userId, password: hash });
    }
  }

  const granted = await opts.db.insert(roles).values({ userId, role: "admin" }).onConflictDoNothing().returning({ userId: roles.userId });
  // Re-running is a no-op: only real changes are audited.
  if (created || granted.length || opts.password) {
    await audit(opts.db, {
      actorId: null,
      action: "role.grant",
      entity: "user",
      entityId: userId,
      diff: { role: "admin", via: opts.passwordless ? "bootstrap" : "cli", password: Boolean(opts.password) },
    });
  }
  return { userId, created };
}
