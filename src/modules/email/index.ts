import "server-only";
import { randomUUID } from "node:crypto";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { createEmailSender, type EmailSender, type SendEmailInput, type SendResult, type Transport } from "./send";
import { createDbEmailStore, type EmailStore } from "./store";
import { lookupSuppression } from "./suppressions";
import { DEFAULT_EMAIL_BRAND, setEmailBrand, type EmailBrand } from "../../../emails/_components/brand";
import { setEmailCopy, type CopyOverrides } from "../../../emails/_components/copy";
import { applyFooterSwitches } from "./footer";
import { renderTemplate, type RenderedEmail, type TemplateName, type TemplateProps } from "./templates";

/**
 * email module: transactional email over Resend, React Email templates (emails/), the
 * email_log / email_queue tables and the Resend webhook handler. Phase 8 adds the email
 * center: suppressions, subscribers (double opt-in), broadcasts and the admin pages.
 *
 * - From hey@shakilxvs.com (EMAIL_FROM), typed template names, reply-to and tags.
 * - Idempotent: the same template + recipient + props isn't sent twice within 24 hours.
 * - Free tier guard: past 100 sends in 24 hours (or 3,000 this month), mail is queued
 *   (critical mail has a reserve; broadcasts may use at most 60 a day).
 * - Suppressed addresses (bounces, complaints, unsubscribes, manual) get no non-critical mail.
 * - Without RESEND_API_KEY nothing is sent: the template name and recipient domain are logged.
 */

export type { SendEmailInput, SendResult } from "./send";

const holder = globalThis as typeof globalThis & { __shakilxvsEmail?: EmailSender };

export function emailStore(): EmailStore {
  return createDbEmailStore(getDb());
}

/** Local/e2e only (EMAIL_SINK=1, never on Vercel): accepts mail without sending it anywhere. */
function sinkTransport(): Transport {
  return async (email) => {
    console.info(`[email] sink: template=${email.tags.find((t) => t.name === "template")?.value ?? "?"}`);
    return { id: `sink_${randomUUID()}` };
  };
}

/** The app's sender, built on first use from the validated env. */
export function getEmailSender(): EmailSender {
  if (holder.__shakilxvsEmail) return holder.__shakilxvsEmail;
  const e = env();
  const sink = e.EMAIL_SINK === "1" && !e.VERCEL;
  holder.__shakilxvsEmail = createEmailSender({
    apiKey: e.RESEND_API_KEY,
    transport: sink ? sinkTransport() : undefined,
    from: e.EMAIL_FROM,
    hashKey: e.authSecret,
    store: emailStore(),
    suppression: (hash) => lookupSuppression(getDb(), hash),
    brand: loadEmailBrand,
    copy: loadEmailCopy,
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

/** The bare address in EMAIL_FROM ("shakilxvs <hey@shakilxvs.com>" → hey@shakilxvs.com): replies go there. */
export function replyToAddress(): string {
  const from = env().EMAIL_FROM;
  return from.match(/<([^>]+)>/)?.[1]?.trim() ?? from.trim();
}

/**
 * The footer facts every email shows, from Admin → Settings (socials, contact email) and
 * Admin → Site → Contact (city, country, address, phone), less the lines switched off in
 * Email → Templates → Shared footer. Cached with the site content and the email text.
 */
export async function loadEmailBrand(): Promise<EmailBrand> {
  // Unreadable email text means no switches are off: the footer then shows what the site has.
  const [brand, copy] = await Promise.all([loadSiteBrand(), loadEmailCopy().catch((): CopyOverrides => ({}))]);
  return applyFooterSwitches(brand, copy._layout);
}

/** The footer facts before the email-only switches. */
async function loadSiteBrand(): Promise<EmailBrand> {
  const [{ getSiteSettings, getSocialProfiles }, { getSiteGlobals }] = await Promise.all([import("@/modules/settings"), import("@/modules/site/site-queries")]);
  const [settings, globals, profiles] = await Promise.all([getSiteSettings(), getSiteGlobals(), getSocialProfiles()]);
  const contact = globals.contact;
  const place = [contact.city, contact.country].filter(Boolean).join(", ");
  const address = contact.address.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const placeShown = Boolean(contact.city) && address.some((l) => l.toLowerCase().includes(contact.city.toLowerCase()));
  const addressLines = placeShown || !place ? address : [...address, place];
  return {
    ...DEFAULT_EMAIL_BRAND,
    tagline: globals.footer.tagline || DEFAULT_EMAIL_BRAND.tagline,
    addressLines,
    phone: contact.phone,
    email: settings.contactEmail || DEFAULT_EMAIL_BRAND.email,
    socials: profiles.slice(0, 6).map((p) => ({ label: p.label, href: p.href })),
  };
}

/** The owner's wording for system emails, cached with the content and refreshed on save. */
export async function loadEmailCopy(): Promise<CopyOverrides> {
  const [{ readContent, CONTENT_TAGS }, { listEmailCopy }] = await Promise.all([import("@/modules/content/source"), import("./copy-store")]);
  return readContent({ tag: CONTENT_TAGS.email, key: ["email-copy", "v1"], db: listEmailCopy, seed: () => ({}) });
}

/**
 * Renders a template with the live footer settings and wording (admin previews). `draft`
 * previews unsaved wording for one template without storing it.
 */
export async function renderEmail<N extends TemplateName>(
  name: N,
  props: TemplateProps<N>,
  draft?: { template: string; copy: Record<string, string> },
): Promise<RenderedEmail> {
  const [site, saved] = await Promise.all([loadSiteBrand().catch(() => DEFAULT_EMAIL_BRAND), loadEmailCopy().catch((): CopyOverrides => ({}))]);
  const copy = draft ? { ...saved, [draft.template]: draft.copy } : saved;
  // Unsaved footer switches show in the preview too.
  setEmailBrand(applyFooterSwitches(site, copy._layout));
  setEmailCopy(copy);
  return renderTemplate(name, props);
}

/**
 * Cancels an email Resend is holding for later (composer "Schedule"). Returns false when Resend
 * says it can't (already sent, or unknown). The log row moves to "cancelled".
 */
export async function cancelScheduledEmail(providerMessageId: string): Promise<boolean> {
  const e = env();
  const sinkId = e.EMAIL_SINK === "1" && !e.VERCEL && providerMessageId.startsWith("sink_");
  if (!sinkId) {
    if (!e.RESEND_API_KEY) return false;
    const res = await fetch(`https://api.resend.com/emails/${encodeURIComponent(providerMessageId)}/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${e.RESEND_API_KEY}` },
    });
    if (!res.ok) return false;
  }
  const store = emailStore();
  const row = await store.findByProviderId(providerMessageId).catch(() => undefined);
  if (row) await store.setStatus(row.id, "cancelled").catch(() => undefined);
  return true;
}
