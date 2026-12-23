import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { EmailLayout, Facts, Highlight, P, Small, TextLink } from "./_components/layout";

export type PaymentReceiptProps = {
  clientName: string;
  invoiceNumber: string;
  receiptNumber: string;
  amount: string;
  method: string;
  paidOn: string;
  url: string;
  /** Set when the invoice is only partly paid: what is still due, e.g. "USD 600.00". */
  balanceDue?: string;
};

/**
 * Editable words (Email → Templates). Placeholders: {name}, {invoice}, {receipt}, {amount},
 * {method}, {paid_on}, {balance_due}.
 */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Receipt {receipt}: payment verified" },
    preview: { label: "Preview line", default: "Payment verified: {amount} for {invoice}. Thank you." },
    heading: { label: "Heading", default: "Payment received. Thank you." },
    intro: {
      label: "First paragraph",
      default: "Hi {name}, we've verified your payment. Invoice {invoice} is now paid in full.",
      multiline: true,
    },
    intro_partial: {
      label: "First paragraph (partly paid)",
      default: "Hi {name}, we've verified your payment. {balance_due} is still due on invoice {invoice}.",
      hint: "When part of the invoice is still due.",
      multiline: true,
    },
    label_receipt: { label: "Label: receipt", default: "Receipt" },
    label_invoice: { label: "Label: invoice", default: "Invoice" },
    label_amount: { label: "Label: amount", default: "Amount" },
    label_method: { label: "Label: method", default: "Method" },
    label_paid_on: { label: "Label: paid on", default: "Paid on" },
    label_still_due: { label: "Label: still due", default: "Still due" },
    button: { label: "Button", default: "View invoice" },
    small: { label: "Small print", default: "Need a different billing name or address on the receipt? Reply to this email.", multiline: true },
    footer_note: { label: "Footer note", default: "Keep this email for your records." },
  },
  ["name", "invoice", "receipt", "amount", "method", "paid_on", "balance_due"],
);

/** Receipt, sent when an admin verifies the payment. */
export default function PaymentReceipt(props: PaymentReceiptProps) {
  const { clientName, invoiceNumber, receiptNumber, amount, method, paidOn, url, balanceDue } = props;
  const t = copyFor("payment-receipt", TEXT);
  const v = {
    name: clientName,
    invoice: invoiceNumber,
    receipt: receiptNumber,
    amount,
    method,
    paid_on: paidOn,
    balance_due: balanceDue ?? "",
  };
  return (
    <EmailLayout illustration={"payment"} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t(balanceDue ? "intro_partial" : "intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Highlight label={t("label_amount")} value={amount} />
      <Facts
        items={[
          [t("label_receipt"), receiptNumber],
          [t("label_invoice"), invoiceNumber],
          [t("label_method"), method],
          [t("label_paid_on"), paidOn],
          [t("label_still_due"), balanceDue],
        ]}
      />
      <TextLink href={url}>{t("button", v)}</TextLink>
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

PaymentReceipt.PreviewProps = {
  clientName: "Ayesha",
  invoiceNumber: "INV-2026-031",
  receiptNumber: "RCT-2026-019",
  amount: "USD 2,400.00",
  method: "Wise transfer",
  paidOn: "28 Dec 2026",
  url: "https://shakilxvs.com/portal/invoices/INV-2026-031/receipt",
} satisfies PaymentReceiptProps;
