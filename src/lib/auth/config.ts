import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { twoFactor } from "better-auth/plugins/two-factor";
import type { Db } from "@/lib/db/client";
import { accounts, rateLimits, sessions, twoFactors, users, verifications } from "@/lib/db/schema";
import type { SendEmailInput } from "@/lib/email";
import { isAllowListedAdmin } from "./roles";

export type AuthDeps = {
  db: Db;
  secret: string;
  baseURL: string;
  adminEmails: readonly string[];
  /** The email module's sendEmail (tests pass a recorder). */
  sendEmail: (input: SendEmailInput) => Promise<unknown>;
  production: boolean;
  trustedOrigins?: string[];
};

/**
 * Better Auth for shakilxvs.
 * - Email + password and magic link. Public sign-up is off: accounts come from invites or the admin CLI.
 * - Admin emails can't use magic links (they must pass password + TOTP).
 * - Sessions live in Postgres: 12h idle expiry, refreshed hourly; the 7-day cap is enforced by requireRole().
 */
export function createAuth(deps: AuthDeps) {
  return betterAuth({
    appName: "shakilxvs",
    baseURL: deps.baseURL,
    secret: deps.secret,
    trustedOrigins: deps.trustedOrigins,
    database: drizzleAdapter(deps.db, {
      provider: "pg",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        twoFactor: twoFactors,
        rateLimit: rateLimits,
      },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await deps.sendEmail({
          template: "password-reset",
          to: user.email,
          props: { url, expiresInMinutes: 60 },
        });
      },
    },
    session: {
      expiresIn: 60 * 60 * 12,
      updateAge: 60 * 60,
      freshAge: 60 * 10,
    },
    rateLimit: {
      enabled: deps.production,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-in/magic-link": { window: 60, max: 3 },
        "/two-factor/verify-totp": { window: 60, max: 5 },
        "/two-factor/verify-backup-code": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
      },
    },
    advanced: {
      useSecureCookies: deps.production,
      database: { generateId: "uuid" },
    },
    plugins: [
      twoFactor({ issuer: "shakilxvs" }),
      magicLink({
        disableSignUp: true,
        expiresIn: 60 * 10,
        storeToken: "hashed",
        sendMagicLink: async ({ email, url }) => {
          // Same response either way, so admin emails can't be discovered from this endpoint.
          if (isAllowListedAdmin(email, deps.adminEmails)) return;
          await deps.sendEmail({ template: "magic-link", to: email, props: { url, expiresInMinutes: 10 } });
        },
      }),
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
