import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { EmailLayout, Facts, P, Small, TextLink } from "./_components/layout";

export type PaymentProofReceivedProps = {
  clientName: string;
  invoiceNumber: string;
  amount: string;
  method: string;
  url: string;
};

/** Editable words (Email → Templates). Placeholders: {name}, {invoice}, {amount}, {method}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Payment proof received for {invoice}" },
    preview: { label: "Preview line", default: "We received your payment proof for {invoice}. We'll confirm soon." },
    heading: { label: "Heading", default: "We received your payment proof" },
    intro: {
      label: "First paragraph",
      default: "Thanks, {name}. We'll check the payment against our account and send a receipt once it's verified, usually within one working day.",
      multiline: true,
    },
    label_invoice: { label: "Label: invoice", default: "Invoice" },
    label_amount: { label: "Label: amount", default: "Amount" },
    label_method: { label: "Label: method", default: "Method" },
    label_status: { label: "Label: status", default: "Status" },
    status: { label: "Status", default: "Waiting for verification" },
    button: { label: "Button", default: "View invoice" },
    small: {
      label: "Small print",
      default: "Bank and crypto transfers can take a little longer to arrive. Nothing more is needed from you.",
      multiline: true,
    },
    footer_note: { label: "Why they got it", default: "You're getting this because you're a shakilxvs client." },
  },
  ["name", "invoice", "amount", "method"],
);

/** To the client after they upload payment proof. Verification is manual. */
export default function PaymentProofReceived({ clientName, invoiceNumber, amount, method, url }: PaymentProofReceivedProps) {
  const t = copyFor("payment-proof-received", TEXT);
  const v = { name: clientName, invoice: invoiceNumber, amount, method };
  return (
    <EmailLayout illustration={"payment"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_invoice"), invoiceNumber],
          [t("label_amount"), amount],
          [t("label_method"), method],
          [t("label_status"), t("status", v)],
        ]}
      />
      <TextLink href={url}>{t("button", v)}</TextLink>
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

PaymentProofReceived.PreviewProps = {
  clientName: "Ayesha",
  invoiceNumber: "INV-2026-031",
  amount: "USD 2,400.00",
  method: "Wise transfer",
  url: "https://shakilxvs.com/portal/invoices/INV-2026-031",
} satisfies PaymentProofReceivedProps;
