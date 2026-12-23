import "server-only";
import { ownerAlertRecipients } from "@/modules/email/alert-recipient";
import type { AnswerSnapshot } from "@/lib/db/schema";
import { siteUrl } from "@/lib/site-url";
import { sendEmail } from "@/modules/email";
import type { AlertAnswer } from "../../../emails/application-alert";
import type { StoredFile } from "./applications";
import { answerText } from "./applications-csv";

/** A stored application, as the two emails need it. */
export type ApplicationNotice = {
  id: string;
  ref: string;
  /** The role's title, or "General application". */
  role: string;
  general: boolean;
  name: string;
  email: string;
  answers: AnswerSnapshot[];
  files: StoredFile[];
};

/** A short text question that asks where someone lives, when the form has no address question. */
const LOCATION_LABEL = /\b(location|based|city|country|where do you live)\b/i;

const isWebLink = (s: string) => /^https?:\/\/\S+$/i.test(s);

/**
 * The admin alert's props. Phone and location (the first phone question, and the first address or
 * "where are you based" question) move up into the facts; every other answered question follows
 * in form order. Uploads link to the admin file route, which needs an admin session, so a file
 * never leaves the private store through an email.
 */
export function applicationAlertProps(n: ApplicationNotice, base = siteUrl()) {
  const filesFor = (key: string) => n.files.filter((f) => f.fieldKey === key);
  const answered = n.answers.filter((a) => answerText(a) !== "" || (a.type === "file" && filesFor(a.key).length > 0));
  const phone = answered.find((a) => a.type === "phone");
  const location = answered.find((a) => a.type === "address") ?? answered.find((a) => a.type === "text" && LOCATION_LABEL.test(a.label));

  const answers: AlertAnswer[] = answered
    .filter((a) => a !== phone && a !== location)
    .map((a) => {
      const text = answerText(a);
      if (a.type === "file") {
        const own = filesFor(a.key);
        if (own.length) return { label: a.label, links: own.map((f) => ({ text: f.name || a.label, href: `${base}/api/admin/applications/files/${f.id}` })) };
      }
      if (a.type === "url" && isWebLink(text)) return { label: a.label, links: [{ text, href: text }] };
      return { label: a.label, value: text };
    });

  return {
    role: n.role,
    general: n.general || undefined,
    name: n.name,
    email: n.email,
    phone: phone ? answerText(phone) : undefined,
    location: location ? answerText(location) : undefined,
    reference: n.ref,
    answers,
    hasFiles: n.files.length > 0 || undefined,
    adminUrl: `${base}/admin/applications/${n.id}`,
  };
}

/**
 * The confirmation to the applicant and an alert to the owner (ownerAlertRecipients) (reply-to = the
 * applicant), for role and general applications alike. Never throws: a mail problem must not
 * undo a stored application. Logs carry the reference only, never the applicant's details.
 */
export async function notifyApplication(n: ApplicationNotice): Promise<void> {
  try {
    const alert = applicationAlertProps(n);
    const jobs = [
      sendEmail({
        template: "application-received",
        to: n.email,
        props: { name: n.name.split(/\s+/)[0] || n.name, role: n.role, reference: n.ref },
        tags: { ref: n.ref },
      }),
      ...(await ownerAlertRecipients()).map((to) => sendEmail({ template: "application-alert", to, props: alert, replyTo: n.email, tags: { ref: n.ref } })),
    ];
    const results = await Promise.allSettled(jobs);
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed) console.error(JSON.stringify({ event: "application.email_failed", ref: n.ref, failed, total: jobs.length }));
  } catch (err) {
    console.error(JSON.stringify({ event: "application.email_failed", ref: n.ref, error: (err as Error)?.name ?? "Error" }));
  }
}
