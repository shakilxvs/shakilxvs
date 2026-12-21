import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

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

/** Receipt, sent when an admin verifies the payment. */
export default function PaymentReceipt(props: PaymentReceiptProps) {
  const { clientName, invoiceNumber, receiptNumber, amount, method, paidOn, url, balanceDue } = props;
  return (
    <EmailLayout
      preview={`Payment verified: ${amount} for ${invoiceNumber}. Thank you.`}
      heading="Payment received. Thank you."
      footerNote="Keep this email for your records."
    >
      <P>
        {balanceDue
          ? `Hi ${clientName}, we've verified your payment. ${balanceDue} is still due on invoice ${invoiceNumber}.`
          : `Hi ${clientName}, we've verified your payment. Invoice ${invoiceNumber} is now paid in full.`}
      </P>
      <Facts
        items={[
          ["Receipt", receiptNumber],
          ["Invoice", invoiceNumber],
          ["Amount", amount],
          ["Method", method],
          ["Paid on", paidOn],
          ["Still due", balanceDue],
        ]}
      />
      <Cta href={url}>View invoice</Cta>
      <Small>Need a different billing name or address on the receipt? Reply to this email.</Small>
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
