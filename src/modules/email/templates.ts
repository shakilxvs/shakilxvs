import { render, toPlainText } from "@react-email/render";
import { createElement, type FunctionComponent, type ReactElement } from "react";
import Announcement from "../../../emails/announcement";
import Compose from "../../../emails/compose";
import ApplicationReceived from "../../../emails/application-received";
import ApplicationStatusUpdate from "../../../emails/application-status";
import ContactAlert from "../../../emails/contact-alert";
import ContactReceived from "../../../emails/contact-received";
import InquiryAlert from "../../../emails/inquiry-alert";
import InquiryReceived from "../../../emails/inquiry-received";
import InterviewInvite from "../../../emails/interview-invite";
import InvoiceIssued from "../../../emails/invoice-issued";
import InvoiceReminder from "../../../emails/invoice-reminder";
import MagicLink from "../../../emails/magic-link";
import Offer from "../../../emails/offer";
import PasswordReset from "../../../emails/password-reset";
import PortalInvite from "../../../emails/portal-invite";
import PaymentProofAlert from "../../../emails/payment-proof-alert";
import PaymentProofReceived from "../../../emails/payment-proof-received";
import PaymentProofRejected from "../../../emails/payment-proof-rejected";
import PaymentReceipt from "../../../emails/payment-receipt";
import SecurityAlert from "../../../emails/security-alert";
import ShopDownloadReady from "../../../emails/shop-download-ready";
import ShopOrderAlert from "../../../emails/shop-order-alert";
import ShopOrderPlaced from "../../../emails/shop-order-placed";
import ShopOrderStatus from "../../../emails/shop-order-status";
import SubscribeConfirm from "../../../emails/subscribe-confirm";
import TeamInvite from "../../../emails/team-invite";
import TotpEnabled from "../../../emails/totp-enabled";
import WorkActivity from "../../../emails/work-activity";
import WorkComment from "../../../emails/work-comment";
import WorkDeadlineDigest from "../../../emails/work-deadline-digest";
import WorkTaskAssigned from "../../../emails/work-task-assigned";
import WorkTaskUpdate from "../../../emails/work-task-update";

export type EmailCategory =
  | "auth"
  | "security"
  | "inquiry"
  | "team"
  | "recruitment"
  | "billing"
  | "shop"
  | "announcement"
  | "subscription"
  | "work"
  | "direct";

// Props come from the component's parameter only; PreviewProps and subject() must not narrow them.
type TemplateComponent<P> = ((props: P) => ReactElement) & { PreviewProps: NoInfer<P> };

type TemplateDef<P> = {
  component: TemplateComponent<P>;
  subject: (props: NoInfer<P>) => string;
  category: EmailCategory;
  /**
   * Critical mail (sign-in, security) may use the reserved part of the daily cap, so a burst of
   * announcements can never lock people out.
   */
  critical?: boolean;
};

function define<P>(def: TemplateDef<P>): TemplateDef<P> {
  return def;
}

/** Every email the app can send. Subjects use sentence case and the lowercase brand name. */
export const TEMPLATES = {
  "inquiry-received": define({
    component: InquiryReceived,
    subject: () => "We have your brief | shakilxvs",
    category: "inquiry",
  }),
  "inquiry-alert": define({
    component: InquiryAlert,
    subject: (p) => `New brief: ${p.name}${p.company ? ` (${p.company})` : ""}`,
    category: "inquiry",
    critical: true,
  }),
  "contact-received": define({
    component: ContactReceived,
    subject: (p) => (p.support ? "We have your support request | shakilxvs" : "We have your message | shakilxvs"),
    category: "inquiry",
  }),
  "contact-alert": define({
    component: ContactAlert,
    subject: (p) => `New ${p.topic.toLowerCase()}: ${p.name}${p.company ? ` (${p.company})` : ""}`,
    category: "inquiry",
    critical: true,
  }),
  "magic-link": define({
    component: MagicLink,
    subject: () => "Your shakilxvs sign-in link",
    category: "auth",
    critical: true,
  }),
  "password-reset": define({
    component: PasswordReset,
    subject: () => "Reset your shakilxvs password",
    category: "auth",
    critical: true,
  }),
  "totp-enabled": define({
    component: TotpEnabled,
    subject: () => "Two-step verification is on | shakilxvs",
    category: "security",
    critical: true,
  }),
  "security-alert": define({
    component: SecurityAlert,
    subject: (p) => `Security alert: ${SECURITY_SUBJECT[p.event]} | shakilxvs`,
    category: "security",
    critical: true,
  }),
  "team-invite": define({
    component: TeamInvite,
    subject: (p) => `${p.inviterName} invited you to join shakilxvs`,
    category: "team",
  }),
  "portal-invite": define({
    component: PortalInvite,
    subject: (p) => `${p.inviterName} invited you to your shakilxvs client portal`,
    category: "billing",
  }),
  "application-received": define({
    component: ApplicationReceived,
    subject: (p) => `Application received: ${p.role}${p.reference ? ` [${p.reference}]` : ""}`,
    category: "recruitment",
  }),
  "application-status": define({
    component: ApplicationStatusUpdate,
    subject: (p) => `Your application for ${p.role} | shakilxvs`,
    category: "recruitment",
  }),
  "interview-invite": define({
    component: InterviewInvite,
    subject: (p) => `Interview invite: ${p.role} | shakilxvs`,
    category: "recruitment",
  }),
  offer: define({
    component: Offer,
    subject: (p) => `Your offer: ${p.role} at shakilxvs`,
    category: "recruitment",
  }),
  "invoice-issued": define({
    component: InvoiceIssued,
    subject: (p) => `Invoice ${p.invoiceNumber}: ${p.total}, due ${p.dueDate}`,
    category: "billing",
  }),
  "payment-proof-received": define({
    component: PaymentProofReceived,
    subject: (p) => `Payment proof received for ${p.invoiceNumber}`,
    category: "billing",
  }),
  "payment-proof-alert": define({
    component: PaymentProofAlert,
    subject: (p) => `Payment proof to check: ${p.invoiceNumber} (${p.amount})`,
    category: "billing",
    critical: true,
  }),
  "payment-proof-rejected": define({
    component: PaymentProofRejected,
    subject: (p) => `We couldn't confirm your payment for ${p.invoiceNumber} yet`,
    category: "billing",
  }),
  "invoice-reminder": define({
    component: InvoiceReminder,
    subject: (p) => `Reminder: invoice ${p.invoiceNumber}, ${p.amountDue} ${p.overdue ? "overdue" : `due ${p.dueDate}`}`,
    category: "billing",
  }),
  "payment-receipt": define({
    component: PaymentReceipt,
    subject: (p) => `Receipt ${p.receiptNumber}: payment verified`,
    category: "billing",
  }),
  "shop-order-placed": define({
    component: ShopOrderPlaced,
    subject: (p) => `Order ${p.orderRef} received | shakilxvs shop`,
    category: "shop",
  }),
  "shop-order-alert": define({
    component: ShopOrderAlert,
    subject: (p) => `New order ${p.orderRef}: ${p.total}`,
    category: "shop",
    critical: true,
  }),
  "shop-order-status": define({
    component: ShopOrderStatus,
    subject: (p) => `${p.status}: order ${p.orderRef} | shakilxvs shop`,
    category: "shop",
  }),
  "shop-download-ready": define({
    component: ShopDownloadReady,
    subject: (p) => `Your download for ${p.orderRef} | shakilxvs shop`,
    category: "shop",
  }),
  compose: define({
    component: Compose,
    subject: (p) => p.subject,
    category: "direct",
  }),
  announcement: define({
    component: Announcement,
    subject: (p) => p.heading,
    category: "announcement",
  }),
  "subscribe-confirm": define({
    component: SubscribeConfirm,
    subject: () => "Confirm your shakilxvs subscription",
    category: "subscription",
  }),
  "work-task-update": define({
    component: WorkTaskUpdate,
    subject: (p) => `[${p.businessName}] ${p.event}: ${p.taskTitle}`,
    category: "work",
  }),
  "work-activity": define({
    component: WorkActivity,
    subject: (p) => `Work: ${p.actorName}, ${p.title}`,
    category: "work",
  }),
  "work-deadline-digest": define({
    component: WorkDeadlineDigest,
    subject: (p) => {
      const n = p.groups.reduce((s, g) => s + g.tasks.length, 0);
      return `${p.daysBefore} day${p.daysBefore === 1 ? "" : "s"} left: ${n} deadline task${n === 1 ? "" : "s"}`;
    },
    category: "work",
  }),
  "work-task-assigned": define({
    component: WorkTaskAssigned,
    subject: (p) => `You're on: ${p.taskTitle} (${p.businessName})`,
    category: "work",
  }),
  "work-comment": define({
    component: WorkComment,
    subject: (p) => `${p.authorName} commented on ${p.taskTitle}`,
    category: "work",
  }),
};

const SECURITY_SUBJECT = {
  "new-sign-in": "new sign-in",
  "password-changed": "password changed",
  "totp-disabled": "two-step verification turned off",
  "backup-codes-regenerated": "new backup codes",
} as const;

export type TemplateName = keyof typeof TEMPLATES;
export type TemplateProps<N extends TemplateName> = (typeof TEMPLATES)[N] extends TemplateDef<infer P> ? P : never;
export const TEMPLATE_NAMES = Object.keys(TEMPLATES) as TemplateName[];

export function isTemplateName(value: string): value is TemplateName {
  return Object.hasOwn(TEMPLATES, value);
}

/** html-to-text uppercases headings by default, which would print "SHAKILXVS". */
const KEEP_HEADING_CASE = ["h1", "h2", "h3"].map((selector) => ({ selector, options: { uppercase: false } }));

export type RenderedEmail = { subject: string; html: string; text: string };

/** Renders a template to subject, HTML and the plain-text alternative. */
export async function renderTemplate<N extends TemplateName>(name: N, props: TemplateProps<N>): Promise<RenderedEmail> {
  const def = TEMPLATES[name] as unknown as TemplateDef<TemplateProps<N>>;
  const component = def.component as unknown as FunctionComponent<Record<string, unknown>>;
  const element = createElement(component, props as Record<string, unknown>);
  const html = await render(element);
  const text = toPlainText(html, { selectors: KEEP_HEADING_CASE })
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { subject: def.subject(props), html, text };
}

export function templateMeta(name: TemplateName): { category: EmailCategory; critical: boolean } {
  const def = TEMPLATES[name];
  return { category: def.category, critical: "critical" in def ? Boolean(def.critical) : false };
}
