import "server-only";
import { ownerAlertRecipients } from "@/modules/email/alert-recipient";
import { siteUrl } from "@/lib/site-url";
import { sendEmail } from "@/modules/email";
import { PROJECT_TYPES } from "./options";
import { bareLabel } from "./routes";
import type { ContactSubmission } from "./contact-schema";
import type { Brief } from "./schema";

/** Plain props for the two inquiry emails, built from a validated brief. */
export function inquiryEmailProps(data: Brief, inquiryId: string | null, base = siteUrl()) {
  const projectType = PROJECT_TYPES.find((t) => t.value === data.type)?.label ?? data.type;
  const budget = data.budget === "Not sure yet" ? data.budget : `USD ${data.budget}`;
  return {
    received: { name: data.name, projectType, budget, timeline: data.timeline },
    alert: {
      name: data.name,
      email: data.email,
      company: data.company || undefined,
      projectType,
      scope: data.scope.length ? data.scope.join(", ") : undefined,
      budget,
      timeline: data.timeline,
      deadline: data.deadline || undefined,
      message: data.message || undefined,
      adminUrl: `${base}/admin/inquiries${inquiryId ? `/${inquiryId}` : ""}`,
    },
  };
}

/**
 * Confirmation to the sender and an alert to the owner (ownerAlertRecipients) (reply-to = sender).
 * Never throws: a mail problem must not undo a stored brief. Errors log without addresses.
 */
export async function notifyInquiry(data: Brief, ref: string, inquiryId: string | null): Promise<void> {
  const props = inquiryEmailProps(data, inquiryId);
  const jobs = [
    sendEmail({ template: "inquiry-received", to: data.email, props: props.received, tags: { ref } }),
    ...(await ownerAlertRecipients()).map((to) =>
      sendEmail({ template: "inquiry-alert", to, props: props.alert, replyTo: data.email, tags: { ref } }),
    ),
  ];
  const results = await Promise.allSettled(jobs);
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed) console.error(JSON.stringify({ event: "inquiry.email_failed", ref, failed, total: jobs.length }));
}

/** Plain props for the two short-form emails (general, partnership, consultation, support). */
export function contactEmailProps(data: ContactSubmission, ref: string, inquiryId: string | null, base = siteUrl()) {
  const r = data.route;
  const facts = r.fields
    .map((f) => [bareLabel(f.label), data.extras[f.name] ?? ""] as const)
    .filter(([, v]) => v !== "")
    .map(([label, value]) => ({ label, value }));
  return {
    received: { name: data.name, topic: r.label, support: Boolean(r.support), reference: ref, facts },
    alert: {
      topic: r.label,
      name: data.name,
      email: data.email,
      company: data.company || undefined,
      facts,
      message: data.message,
      adminUrl: `${base}/admin/inquiries${inquiryId ? `/${inquiryId}` : ""}`,
    },
  };
}

/** Same as notifyInquiry, for the short forms. Never throws. */
export async function notifyContact(data: ContactSubmission, ref: string, inquiryId: string | null): Promise<void> {
  const props = contactEmailProps(data, ref, inquiryId);
  const jobs = [
    sendEmail({ template: "contact-received", to: data.email, props: props.received, tags: { ref } }),
    ...(await ownerAlertRecipients()).map((to) =>
      sendEmail({ template: "contact-alert", to, props: props.alert, replyTo: data.email, tags: { ref } }),
    ),
  ];
  const results = await Promise.allSettled(jobs);
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed) console.error(JSON.stringify({ event: "inquiry.email_failed", ref, failed, total: jobs.length }));
}
