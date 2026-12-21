import "server-only";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { createEmailSender, type EmailSender, type SendEmailInput, type SendResult } from "./send";
import { createDbEmailStore, type EmailStore } from "./store";

/**
 * email module: transactional email over Resend, React Email templates (emails/), the
 * email_log / email_queue tables and the Resend webhook handler.
 *
 * - From hey@shakilxvs.com (EMAIL_FROM), typed template names, reply-to and tags.
 * - Idempotent: the same template + recipient + props isn't sent twice within 24 hours.
 * - Free tier guard: past 100 sends in 24 hours, mail is queued (critical mail has a reserve).
 * - Without RESEND_API_KEY nothing is sent: the template name and recipient domain are logged.
 */

export type { SendEmailInput, SendResult } from "./send";
export { EmailInputError, EmailSendError } from "./send";
export { TEMPLATE_NAMES, type TemplateName, type TemplateProps } from "./templates";

const holder = globalThis as typeof globalThis & { __shakilxvsEmail?: EmailSender };

export function emailStore(): EmailStore {
  return createDbEmailStore(getDb());
}

/** The app's sender, built on first use from the validated env. */
export function getEmailSender(): EmailSender {
  if (holder.__shakilxvsEmail) return holder.__shakilxvsEmail;
  const e = env();
  holder.__shakilxvsEmail = createEmailSender({
    apiKey: e.RESEND_API_KEY,
    from: e.EMAIL_FROM,
    hashKey: e.authSecret,
    store: emailStore(),
    // Local dev, or a Preview deployment that opted in to bootstrap the first admin password
    // without Resend (D-017). Links only, never addresses; never in production.
    devLinks: (e.NODE_ENV === "development" && !e.VERCEL) || (e.VERCEL_ENV === "preview" && e.EMAIL_PREVIEW_LINKS === "1"),
  });
  return holder.__shakilxvsEmail;
}

/** Sends (or queues, or logs without a key) one templated email. */
export function sendEmail(input: SendEmailInput): Promise<SendResult> {
  return getEmailSender().send(input);
}

/** Sends queued overflow while there is room under the daily cap. */
export function drainEmailQueue(opts?: { max?: number }) {
  return getEmailSender().drainQueue(opts);
}
