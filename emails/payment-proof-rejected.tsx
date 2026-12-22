import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, P, Quote, Small } from "./_components/layout";

export type PaymentProofRejectedProps = {
  clientName: string;
  invoiceNumber: string;
  amountDue: string;
  /** The admin's message, written for the client. */
  message: string;
  url: string;
};

/** Editable words (Email → Templates). Placeholders: {name}, {invoice}, {amount_due}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "We couldn't confirm your payment for {invoice} yet" },
    preview: { label: "Preview line", default: "We couldn't confirm your payment for {invoice} yet." },
    heading: { label: "Heading", default: "We couldn't confirm your payment yet" },
    intro: {
      label: "First paragraph",
      default: "Hi {name}, we checked the proof you sent for invoice {invoice} and couldn't match it yet.",
      hint: "Your message to the client follows.",
      multiline: true,
    },
    label_invoice: { label: "Label: invoice", default: "Invoice" },
    label_still_due: { label: "Label: still due", default: "Still due" },
    button: { label: "Button", default: "Send new proof" },
    small: { label: "Small print", default: "If you think this is a mistake, reply to this email and we'll look again.", multiline: true },
    footer_note: { label: "Why they got it", default: "You're getting this because you're a shakilxvs client." },
  },
  ["name", "invoice", "amount_due"],
);

/** To the client when a proof can't be matched yet. The invoice stays open. */
export default function PaymentProofRejected({ clientName, invoiceNumber, amountDue, message, url }: PaymentProofRejectedProps) {
  const t = copyFor("payment-proof-rejected", TEXT);
  const v = { name: clientName, invoice: invoiceNumber, amount_due: amountDue };
  return (
    <EmailLayout preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Quote>{message}</Quote>
      <Facts
        items={[
          [t("label_invoice"), invoiceNumber],
          [t("label_still_due"), amountDue],
        ]}
      />
      <Cta href={url}>{t("button", v)}</Cta>
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

PaymentProofRejected.PreviewProps = {
  clientName: "Ayesha",
  invoiceNumber: "SX-0031",
  amountDue: "USD 2,400.00",
  message: "This payment has not arrived yet. Please send new proof once it shows as completed.",
  url: "https://shakilxvs.com/pay/abcdefghijklmnopqrstuvwx",
} satisfies PaymentProofRejectedProps;
