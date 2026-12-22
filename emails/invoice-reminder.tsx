import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

export type InvoiceReminderProps = {
  clientName: string;
  invoiceNumber: string;
  amountDue: string;
  dueDate: string;
  overdue: boolean;
  url: string;
};

const OVERDUE = "When the due date has passed.";

/** Editable words (Email → Templates). Placeholders: {name}, {invoice}, {amount_due}, {due_date}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Reminder: invoice {invoice}, {amount_due} due {due_date}" },
    subject_overdue: { label: "Subject (overdue)", default: "Reminder: invoice {invoice}, {amount_due} overdue", hint: OVERDUE },
    preview: { label: "Preview line", default: "Invoice {invoice}: {amount_due} is due {due_date}." },
    preview_overdue: { label: "Preview line (overdue)", default: "Invoice {invoice}: {amount_due} was due {due_date}.", hint: OVERDUE },
    heading: { label: "Heading", default: "A reminder about invoice {invoice}" },
    heading_overdue: { label: "Heading (overdue)", default: "Invoice {invoice} is overdue", hint: OVERDUE },
    intro: {
      label: "First paragraph",
      default:
        "Hi {name}, a quick reminder that invoice {invoice} is due on {due_date}. Payment details and the upload for your payment proof are on the invoice page.",
      multiline: true,
    },
    intro_overdue: {
      label: "First paragraph (overdue)",
      default:
        "Hi {name}, a quick reminder that invoice {invoice} was due on {due_date}. Payment details and the upload for your payment proof are on the invoice page.",
      hint: OVERDUE,
      multiline: true,
    },
    label_invoice: { label: "Label: invoice", default: "Invoice" },
    label_amount_due: { label: "Label: amount due", default: "Amount due" },
    label_due: { label: "Label: due date", default: "Due" },
    button: { label: "Button", default: "View and pay" },
    small: {
      label: "Small print",
      default: "Already paid? Upload your proof on the invoice page, or reply to this email, and ignore this reminder.",
      multiline: true,
    },
    footer_note: { label: "Why they got it", default: "You're getting this because you're a shakilxvs client." },
  },
  ["name", "invoice", "amount_due", "due_date"],
);

/** Friendly reminder for an open invoice (daily overdue check, or the admin's button). */
export default function InvoiceReminder({ clientName, invoiceNumber, amountDue, dueDate, overdue, url }: InvoiceReminderProps) {
  const t = copyFor("invoice-reminder", TEXT);
  const v = { name: clientName, invoice: invoiceNumber, amount_due: amountDue, due_date: dueDate };
  return (
    <EmailLayout
      preview={t(overdue ? "preview_overdue" : "preview", v)}
      heading={t(overdue ? "heading_overdue" : "heading", v)}
      footerNote={t("footer_note", v)}
    >
      {paragraphs(t(overdue ? "intro_overdue" : "intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_invoice"), invoiceNumber],
          [t("label_amount_due"), amountDue],
          [t("label_due"), dueDate],
        ]}
      />
      <Cta href={url}>{t("button", v)}</Cta>
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

InvoiceReminder.PreviewProps = {
  clientName: "Ayesha",
  invoiceNumber: "SX-0031",
  amountDue: "USD 2,400.00",
  dueDate: "5 Jan 2027",
  overdue: true,
  url: "https://shakilxvs.com/pay/abcdefghijklmnopqrstuvwx",
} satisfies InvoiceReminderProps;
