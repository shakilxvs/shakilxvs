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

/** To the admins when a client uploads payment proof. Nothing is paid until an admin verifies it. */
export default function PaymentProofAlert(props: PaymentProofAlertProps) {
  const { invoiceNumber, clientName, amount, method, transactionId, sentOn, note, adminUrl } = props;
  return (
    <EmailLayout
      preview={`${clientName} reports ${amount} by ${method} for ${invoiceNumber}. Check it before confirming.`}
      heading="Payment proof to check"
      footerNote="Admin alert. The invoice stays unpaid until you confirm the money has arrived."
    >
      <P>A proof is a claim, not a payment. Check that the money is in the account before you confirm it.</P>
      <Facts
        items={[
          ["Invoice", invoiceNumber],
          ["Client", clientName],
          ["Reported", amount],
          ["Method", method],
          ["Transaction ID", transactionId],
          ["Sent on", sentOn],
        ]}
      />
      {note ? <Quote>{note}</Quote> : null}
      <Cta href={adminUrl}>Review the proof</Cta>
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
