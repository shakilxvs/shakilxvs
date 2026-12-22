import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, Facts, P, Quote } from "./_components/layout";

export type PaymentProofAlertProps = {
  invoiceNumber: string;
  clientName: string;
  /** What the client reports sending. A claim, not a payment. */
  amount: string;
  method: string;
  transactionId: string;
  sentOn: string;
  note?: string;
  adminUrl: string;
};

/** Editable words (Email → Templates). Placeholders: {invoice}, {client}, {amount}, {method}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Payment proof to check: {invoice} ({amount})" },
    preview: { label: "Preview line", default: "{client} reports {amount} by {method} for {invoice}. Check it before confirming." },
    heading: { label: "Heading", default: "Payment proof to check" },
    intro: {
      label: "First paragraph",
      default: "A proof is a claim, not a payment. Check that the money is in the account before you confirm it.",
      multiline: true,
    },
    label_invoice: { label: "Label: invoice", default: "Invoice" },
    label_client: { label: "Label: client", default: "Client" },
    label_reported: { label: "Label: reported amount", default: "Reported" },
    label_method: { label: "Label: method", default: "Method" },
    label_transaction: { label: "Label: transaction ID", default: "Transaction ID" },
    label_sent_on: { label: "Label: sent on", default: "Sent on" },
    button: { label: "Button", default: "Review the proof" },
    footer_note: { label: "Footer note", default: "Admin alert. The invoice stays unpaid until you confirm the money has arrived." },
  },
  ["invoice", "client", "amount", "method"],
);

/** To the admins when a client uploads payment proof. Nothing is paid until an admin verifies it. */
export default function PaymentProofAlert(props: PaymentProofAlertProps) {
  const { invoiceNumber, clientName, amount, method, transactionId, sentOn, note, adminUrl } = props;
  const t = copyFor("payment-proof-alert", TEXT);
  const v = { invoice: invoiceNumber, client: clientName, amount, method };
  return (
    <EmailLayout illustration={"reviewing"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_invoice"), invoiceNumber],
          [t("label_client"), clientName],
          [t("label_reported"), amount],
          [t("label_method"), method],
          [t("label_transaction"), transactionId],
          [t("label_sent_on"), sentOn],
        ]}
      />
      {note ? <Quote>{note}</Quote> : null}
      <Cta href={adminUrl}>{t("button", v)}</Cta>
    </EmailLayout>
  );
}

PaymentProofAlert.PreviewProps = {
  invoiceNumber: "SX-0031",
  clientName: "Ayesha Rahman",
  amount: "USD 2,400.00",
  method: "Wise",
  transactionId: "TW-88213",
  sentOn: "22 Dec 2026",
  note: "Sent from our business account.",
  adminUrl: "https://shakilxvs.com/admin/payments?inv=00000000-0000-0000-0000-000000000000",
} satisfies PaymentProofAlertProps;
