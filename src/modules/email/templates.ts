import { render, toPlainText } from "@react-email/render";
import { createElement, type FunctionComponent, type ReactElement } from "react";
import Announcement from "../../../emails/announcement";
import ApplicationReceived from "../../../emails/application-received";
import ApplicationStatusUpdate from "../../../emails/application-status";
import InquiryAlert from "../../../emails/inquiry-alert";
import InquiryReceived from "../../../emails/inquiry-received";
import InterviewInvite from "../../../emails/interview-invite";
import InvoiceIssued from "../../../emails/invoice-issued";
import MagicLink from "../../../emails/magic-link";
import Offer from "../../../emails/offer";
import PasswordReset from "../../../emails/password-reset";
import PaymentProofReceived from "../../../emails/payment-proof-received";
import PaymentReceipt from "../../../emails/payment-receipt";
import SecurityAlert from "../../../emails/security-alert";
import TeamInvite from "../../../emails/team-invite";
import TotpEnabled from "../../../emails/totp-enabled";

export type EmailCategory = "auth" | "security" | "inquiry" | "team" | "recruitment" | "billing" | "announcement";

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
  "payment-receipt": define({
    component: PaymentReceipt,
    subject: (p) => `Receipt ${p.receiptNumber}: payment verified`,
    category: "billing",
  }),
  announcement: define({
    component: Announcement,
    subject: (p) => p.heading,
    category: "announcement",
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
  return { subject: def.subject(props), html, text: toPlainText(html, { selectors: KEEP_HEADING_CASE }) };
}

export function templateMeta(name: TemplateName): { category: EmailCategory; critical: boolean } {
  const def = TEMPLATES[name];
  return { category: def.category, critical: "critical" in def ? Boolean(def.critical) : false };
}
