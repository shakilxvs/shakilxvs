import { env } from "@/env";
import { getDb } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/site-url";
import { createAuth, type Auth } from "./config";

let instance: Auth | undefined;

/** The app's Better Auth instance, created on first use (never during build). */
export function getAuth(): Auth {
  if (instance) return instance;
  const e = env();
  const baseURL = e.BETTER_AUTH_URL ?? siteUrl();
  const origins = new Set([baseURL]);
  if (process.env.VERCEL_URL) origins.add(`https://${process.env.VERCEL_URL}`);
  if (process.env.VERCEL_BRANCH_URL) origins.add(`https://${process.env.VERCEL_BRANCH_URL}`);
  instance = createAuth({
    db: getDb(),
    secret: e.authSecret,
    baseURL,
    adminEmails: e.ADMIN_EMAILS,
    sendEmail,
    production: e.NODE_ENV === "production",
    trustedOrigins: [...origins],
    google: googleConfig(),
  });
  return instance;
}

/** Google sign-in settings, or undefined unless both env values are set (then the button is hidden). */
export function googleConfig(): { clientId: string; clientSecret: string } | undefined {
  const e = env();
  return e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET ? { clientId: e.GOOGLE_CLIENT_ID, clientSecret: e.GOOGLE_CLIENT_SECRET } : undefined;
}
