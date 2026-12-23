import { render, toPlainText } from "@react-email/render";
import { createElement, type FunctionComponent, type ReactElement } from "react";
import { copyFor, type CopyEntry, type EmailTextDefs } from "../../../emails/_components/copy";
import { LAYOUT_COPY } from "../../../emails/_components/layout";
import Announcement from "../../../emails/announcement";
import Compose from "../../../emails/compose";
import ApplicationAlert, { TEXT as ApplicationAlertText } from "../../../emails/application-alert";
import ApplicationReceived, { TEXT as ApplicationReceivedText } from "../../../emails/application-received";
import ApplicationStatusUpdate, { TEXT as ApplicationStatusText } from "../../../emails/application-status";
import ContactAlert, { TEXT as ContactAlertText } from "../../../emails/contact-alert";
import ContactReceived, { TEXT as ContactReceivedText } from "../../../emails/contact-received";
import InquiryAlert, { TEXT as InquiryAlertText } from "../../../emails/inquiry-alert";
import InquiryReceived, { TEXT as InquiryReceivedText } from "../../../emails/inquiry-received";
import InterviewInvite, { TEXT as InterviewInviteText } from "../../../emails/interview-invite";
import InvoiceIssued, { TEXT as InvoiceIssuedText } from "../../../emails/invoice-issued";
import InvoiceReminder, { TEXT as InvoiceReminderText } from "../../../emails/invoice-reminder";
import MagicLink, { TEXT as MagicLinkText } from "../../../emails/magic-link";
import Offer, { TEXT as OfferText } from "../../../emails/offer";
import PasswordReset, { TEXT as PasswordResetText } from "../../../emails/password-reset";
import PortalInvite, { TEXT as PortalInviteText } from "../../../emails/portal-invite";
import ReviewAlert, { TEXT as ReviewAlertText } from "../../../emails/review-alert";
import ReviewRequest, { TEXT as ReviewRequestText } from "../../../emails/review-request";
import PaymentProofAlert, { TEXT as PaymentProofAlertText } from "../../../emails/payment-proof-alert";
import PaymentProofReceived, { TEXT as PaymentProofReceivedText } from "../../../emails/payment-proof-received";
import PaymentProofRejected, { TEXT as PaymentProofRejectedText } from "../../../emails/payment-proof-rejected";
import PaymentReceipt, { TEXT as PaymentReceiptText } from "../../../emails/payment-receipt";
import SecurityAlert, { SECURITY_EVENT_KEYS, TEXT as SecurityAlertText } from "../../../emails/security-alert";
import ShopDownloadReady, { TEXT as ShopDownloadReadyText } from "../../../emails/shop-download-ready";
import ShopOrderAlert, { TEXT as ShopOrderAlertText } from "../../../emails/shop-order-alert";
import ShopOrderPlaced, { TEXT as ShopOrderPlacedText } from "../../../emails/shop-order-placed";
import ShopOrderStatus, { TEXT as ShopOrderStatusText } from "../../../emails/shop-order-status";
import SubscribeConfirm, { TEXT as SubscribeConfirmText } from "../../../emails/subscribe-confirm";
import ProfileApproved, { TEXT as ProfileApprovedText } from "../../../emails/profile-approved";
import ProfileApprovedAlert, { TEXT as ProfileApprovedAlertText } from "../../../emails/profile-approved-alert";
import ProfileReviewAlert, { TEXT as ProfileReviewAlertText } from "../../../emails/profile-review-alert";
import ProfileSubmitted, { TEXT as ProfileSubmittedText } from "../../../emails/profile-submitted";
import TeamInvite, { TEXT as TeamInviteText } from "../../../emails/team-invite";
import TotpEnabled, { TEXT as TotpEnabledText } from "../../../emails/totp-enabled";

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
  | "direct";

// Props come from the component's parameter only; PreviewProps and subject() must not narrow them.
type TemplateComponent<P> = ((props: P) => ReactElement) & { PreviewProps: NoInfer<P> };

/** Reads one piece of a template's text (override or default), placeholders filled. */
export type TextReader = (key: string, vars?: Record<string, string | number | undefined | null>) => string;

type TemplateDef<P> = {
  component: TemplateComponent<P>;
  /**
   * The template's editable words (emails/<name>.tsx `TEXT`). Absent: the email is written in
   * the composer (compose, announcement), so it has no fixed text.
   */
  text?: EmailTextDefs;
  subject: (props: NoInfer<P>, t: TextReader) => string;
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
    text: InquiryReceivedText,
    subject: (p, t) => t("subject", { name: p.name }),
    category: "inquiry",
  }),
  "inquiry-alert": define({
    component: InquiryAlert,
    text: InquiryAlertText,
    subject: (p, t) => t(p.company ? "subject" : "subject_no_company", { name: p.name, company: p.company ?? "" }),
    category: "inquiry",
    critical: true,
  }),
  "contact-received": define({
    component: ContactReceived,
    text: ContactReceivedText,
    subject: (p, t) => t(p.support ? "subject_support" : "subject", { name: p.name, topic: p.topic, reference: p.reference }),
    category: "inquiry",
  }),
  "contact-alert": define({
    component: ContactAlert,
    text: ContactAlertText,
    subject: (p, t) =>
      t(p.company ? "subject" : "subject_no_company", { topic: p.topic, topic_lower: p.topic.toLowerCase(), name: p.name, company: p.company ?? "" }),
    category: "inquiry",
    critical: true,
  }),
  "magic-link": define({
    component: MagicLink,
    text: MagicLinkText,
    subject: (p, t) => t("subject", { minutes: p.expiresInMinutes }),
    category: "auth",
    critical: true,
  }),
  "password-reset": define({
    component: PasswordReset,
    text: PasswordResetText,
    subject: (p, t) => t("subject", { minutes: p.expiresInMinutes }),
    category: "auth",
    critical: true,
  }),
  "totp-enabled": define({
    component: TotpEnabled,
    text: TotpEnabledText,
    subject: (p, t) => t("subject", { name: p.name ?? "", when: p.when }),
    category: "security",
    critical: true,
  }),
  "security-alert": define({
    component: SecurityAlert,
    text: SecurityAlertText,
    subject: (p, t) => t("subject", { event: t(SECURITY_EVENT_KEYS[p.event].event, { when: p.when }), when: p.when }),
    category: "security",
    critical: true,
  }),
  "team-invite": define({
    component: TeamInvite,
    text: TeamInviteText,
    subject: (p, t) =>
      t(p.hired ? "subject_hired" : "subject", { name: p.name ?? "", inviter: p.inviterName, role: p.role, days: p.expiresInDays }),
    category: "team",
  }),
  "profile-submitted": define({
    component: ProfileSubmitted,
    text: ProfileSubmittedText,
    subject: (p, t) => t("subject", { first: p.name.split(/\s+/)[0] || p.name, name: p.name, what: p.what }),
    category: "team",
  }),
  "profile-review-alert": define({
    component: ProfileReviewAlert,
    text: ProfileReviewAlertText,
    subject: (p, t) => t("subject", { name: p.name, what: p.what }),
    category: "team",
  }),
  "profile-approved": define({
    component: ProfileApproved,
    text: ProfileApprovedText,
    subject: (p, t) => t("subject", { first: p.name.split(/\s+/)[0] || p.name, name: p.name, what: p.what, where: p.where }),
    category: "team",
  }),
  "profile-approved-alert": define({
    component: ProfileApprovedAlert,
    text: ProfileApprovedAlertText,
    subject: (p, t) => t("subject", { name: p.name, what: p.what, approver: p.approver, where: p.where }),
    category: "team",
  }),
  "portal-invite": define({
    component: PortalInvite,
    text: PortalInviteText,
    subject: (p, t) => t("subject", { name: p.name ?? "", inviter: p.inviterName, company: p.company ?? "", days: p.expiresInDays }),
    category: "billing",
  }),
  "review-request": define({
    component: ReviewRequest,
    text: ReviewRequestText,
    subject: (p, t) => t(p.reminder ? "subject_reminder" : "subject", { name: p.name ?? "", company: p.company ?? "", sender: p.senderName, expires: p.expiresOn }),
    category: "billing",
  }),
  "review-alert": define({
    component: ReviewAlert,
    text: ReviewAlertText,
    subject: (p, t) => t("subject", { client: p.company ? `${p.clientName} (${p.company})` : p.clientName, name: p.name, rating: p.rating }),
    category: "billing",
  }),
  "application-received": define({
    component: ApplicationReceived,
    text: ApplicationReceivedText,
    subject: (p, t) => t(p.reference ? "subject" : "subject_no_reference", { name: p.name, role: p.role, reference: p.reference ?? "" }),
    category: "recruitment",
  }),
  "application-alert": define({
    component: ApplicationAlert,
    text: ApplicationAlertText,
    subject: (p, t) => t(p.general ? "subject_general" : "subject", { name: p.name, role: p.role, reference: p.reference }),
    category: "recruitment",
    critical: true,
  }),
  "application-status": define({
    component: ApplicationStatusUpdate,
    text: ApplicationStatusText,
    subject: (p, t) => t("subject", { name: p.name, role: p.role }),
    category: "recruitment",
  }),
  "interview-invite": define({
    component: InterviewInvite,
    text: InterviewInviteText,
    subject: (p, t) => t("subject", { name: p.name, role: p.role, when: p.when, minutes: p.durationMinutes }),
    category: "recruitment",
  }),
  offer: define({
    component: Offer,
    text: OfferText,
    subject: (p, t) => t("subject", { name: p.name, role: p.role, respond_by: p.respondBy }),
    category: "recruitment",
  }),
  "invoice-issued": define({
    component: InvoiceIssued,
    text: InvoiceIssuedText,
    subject: (p, t) =>
      t("subject", {
        name: p.clientName,
        invoice: p.invoiceNumber,
        total: p.total,
        amount_due: p.amountDue ?? p.total,
        due_date: p.dueDate,
        project: p.project ?? "",
        issue_date: p.issueDate ?? "",
      }),
    category: "billing",
  }),
  "payment-proof-received": define({
    component: PaymentProofReceived,
    text: PaymentProofReceivedText,
    subject: (p, t) => t("subject", { name: p.clientName, invoice: p.invoiceNumber, amount: p.amount, method: p.method }),
    category: "billing",
  }),
  "payment-proof-alert": define({
    component: PaymentProofAlert,
    text: PaymentProofAlertText,
    subject: (p, t) => t("subject", { invoice: p.invoiceNumber, client: p.clientName, amount: p.amount, method: p.method }),
    category: "billing",
    critical: true,
  }),
  "payment-proof-rejected": define({
    component: PaymentProofRejected,
    text: PaymentProofRejectedText,
    subject: (p, t) => t("subject", { name: p.clientName, invoice: p.invoiceNumber, amount_due: p.amountDue }),
    category: "billing",
  }),
  "invoice-reminder": define({
    component: InvoiceReminder,
    text: InvoiceReminderText,
    subject: (p, t) =>
      t(p.overdue ? "subject_overdue" : "subject", { name: p.clientName, invoice: p.invoiceNumber, amount_due: p.amountDue, due_date: p.dueDate }),
    category: "billing",
  }),
  "payment-receipt": define({
    component: PaymentReceipt,
    text: PaymentReceiptText,
    subject: (p, t) =>
      t("subject", {
        name: p.clientName,
        invoice: p.invoiceNumber,
        receipt: p.receiptNumber,
        amount: p.amount,
        method: p.method,
        paid_on: p.paidOn,
        balance_due: p.balanceDue ?? "",
      }),
    category: "billing",
  }),
  "shop-order-placed": define({
    component: ShopOrderPlaced,
    text: ShopOrderPlacedText,
    subject: (p, t) => t("subject", { name: p.name, order: p.orderRef }),
    category: "shop",
  }),
  "shop-order-alert": define({
    component: ShopOrderAlert,
    text: ShopOrderAlertText,
    subject: (p, t) => t("subject", { order: p.orderRef, name: p.name, total: p.total, count: p.items.length }),
    category: "shop",
    critical: true,
  }),
  "shop-order-status": define({
    component: ShopOrderStatus,
    text: ShopOrderStatusText,
    subject: (p, t) =>
      t("subject", {
        name: p.name,
        order: p.orderRef,
        status: p.status,
        line: p.line,
        line_lower: p.line.charAt(0).toLowerCase() + p.line.slice(1),
      }),
    category: "shop",
  }),
  "shop-download-ready": define({
    component: ShopDownloadReady,
    text: ShopDownloadReadyText,
    subject: (p, t) =>
      t("subject", { name: p.name, order: p.orderRef, expires: p.expiresIn, file: p.files[0]?.name ?? "", count: p.files.length }),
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
    text: SubscribeConfirmText,
    subject: (p, t) => t("subject", { name: p.name ?? "", days: p.expiresInDays }),
    category: "subscription",
  }),
};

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
  const t = def.text ? (copyFor(name, def.text as { copy: Record<string, CopyEntry> }) as TextReader) : ((k: string) => k);
  return { subject: def.subject(props, t), html, text };
}

/** The editable words of a template, or null when it has none (composer emails). */
export function templateText(name: TemplateName | "_layout"): EmailTextDefs | null {
  if (name === "_layout") return LAYOUT_COPY;
  const def = TEMPLATES[name] as { text?: EmailTextDefs };
  return def.text ?? null;
}

/** Templates whose words the owner can edit, plus the shared footer. */
export const EDITABLE_TEXT_NAMES = [...TEMPLATE_NAMES.filter((n) => templateText(n)), "_layout"] as const;

export function templateMeta(name: TemplateName): { category: EmailCategory; critical: boolean } {
  const def = TEMPLATES[name];
  return { category: def.category, critical: "critical" in def ? Boolean(def.critical) : false };
}
