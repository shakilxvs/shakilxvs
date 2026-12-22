import { randomBytes } from "node:crypto";
import { betterAuth } from "better-auth";
import { and, eq, isNotNull, or } from "drizzle-orm";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { twoFactor } from "better-auth/plugins/two-factor";
import type { Db } from "@/lib/db/client";
import { accounts, people, rateLimits, sessions, twoFactors, users, verifications } from "@/lib/db/schema";
import type { SendEmailInput } from "@/lib/email";
import { isAllowListedAdmin, normalizeEmail } from "./roles";

export type AuthDeps = {
  db: Db;
  secret: string;
  baseURL: string;
  adminEmails: readonly string[];
  /** The email module's sendEmail (tests pass a recorder). */
  sendEmail: (input: SendEmailInput) => Promise<unknown>;
  production: boolean;
  trustedOrigins?: string[];
  /** Google sign-in, only when both values are configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET). */
  google?: { clientId: string; clientSecret: string };
};

/**
 * One-off sign-in links issued on the server (an accepted portal invite signs the client in).
 * The magic-link endpoint hands the link to sendMagicLink; a call that carries one of these
 * random keys in its metadata gets the link back here instead of by email. A request from
 * outside can't know a live key, so it always gets the normal email.
 */
const serverLinks = new Map<string, (url: string) => void>();

/**
 * Better Auth for shakilxvs.
 * - Email + password and magic link. Public sign-up is off: accounts come from invites or the admin CLI.
 * - Admin emails can't use magic links (they must pass password + TOTP).
 * - Sessions live in Postgres: 12h idle expiry, refreshed hourly; the 7-day cap is enforced by requireRole().
 * - Optional Google sign-in (Phase 9, for team members): existing accounts only (no sign-up), linked
 *   by verified email. Never for allow-listed admin emails: Better Auth's TOTP step only guards the
 *   email/password sign-in, so a Google session would skip it.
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
    ...(deps.google
      ? {
          socialProviders: {
            google: { clientId: deps.google.clientId, clientSecret: deps.google.clientSecret, disableSignUp: true, disableImplicitSignUp: true, prompt: "select_account" as const },
          },
          account: { accountLinking: { enabled: true, trustedProviders: ["google"] } },
        }
      : {}),
    databaseHooks: {
      account: {
        create: {
          // Refuse to attach a Google identity to an owner account (TOTP must not be bypassed).
          before: async (account) => {
            if (account.providerId === "credential") return;
            const [user] = await deps.db.select({ email: users.email }).from(users).where(eq(users.id, account.userId)).limit(1);
            if (!user || isAllowListedAdmin(user.email, deps.adminEmails)) return false;
          },
        },
      },
      session: {
        create: {
          // Belt and braces: an admin session may only come from email + password (+ TOTP). The
          // same goes for anyone who turned on two-factor: a magic link or Google must not skip it.
          before: async (session, ctx) => {
            // A suspended or archived team member can't start a session by any method (the
            // owner's suspend also ended every existing one). Same rule as lifecycle.ts.
            const [blocked] = await deps.db
              .select({ id: people.id })
              .from(people)
              .where(and(eq(people.userId, session.userId), or(isNotNull(people.suspendedAt), eq(people.status, "archived"))))
              .limit(1);
            if (blocked) return false;
            const path = ctx?.path ?? "";
            const passwordless =
              path.startsWith("/callback/") || path.startsWith("/sign-in/social") || path.startsWith("/oauth2/") || path.startsWith("/magic-link/");
            if (!passwordless) return;
            const [user] = await deps.db
              .select({ email: users.email, twoFactorEnabled: users.twoFactorEnabled })
              .from(users)
              .where(eq(users.id, session.userId))
              .limit(1);
            if (!user || isAllowListedAdmin(user.email, deps.adminEmails) || user.twoFactorEnabled) return false;
          },
        },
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
        "/two-factor/enable": { window: 60, max: 5 },
        "/two-factor/generate-backup-codes": { window: 60, max: 3 },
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
        sendMagicLink: async ({ email, url, metadata }) => {
          // Same response either way, so admin emails can't be discovered from this endpoint.
          if (isAllowListedAdmin(email, deps.adminEmails)) return;
          // Two-factor accounts sign in with password + code only (the session hook refuses a link anyway).
          const [user] = await deps.db.select({ twoFactorEnabled: users.twoFactorEnabled }).from(users).where(eq(users.email, normalizeEmail(email))).limit(1);
          if (user?.twoFactorEnabled) return;
          const key = (metadata as { serverLink?: unknown } | undefined)?.serverLink;
          const sink = typeof key === "string" ? serverLinks.get(key) : undefined;
          if (sink) return sink(url);
          await deps.sendEmail({ template: "magic-link", to: email, props: { url, expiresInMinutes: 10 } });
        },
      }),
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * A single-use Better Auth sign-in link (the magic-link verify URL, 10 minutes) for `email`,
 * returned instead of emailed. Null when Better Auth wouldn't send one: allow-listed admins and
 * two-factor accounts must sign in with password + code.
 */
export async function issueSignInLink(auth: Auth, email: string, callbackURL: string): Promise<string | null> {
  const key = randomBytes(24).toString("base64url");
  let url: string | null = null;
  serverLinks.set(key, (u) => {
    url = u;
  });
  try {
    await auth.api.signInMagicLink({ body: { email, callbackURL, metadata: { serverLink: key } }, headers: new Headers() });
  } finally {
    serverLinks.delete(key);
  }
  return url;
}
