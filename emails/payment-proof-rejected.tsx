import { Cta, EmailLayout, Facts, P, Quote, Small } from "./_components/layout";

export type PaymentProofRejectedProps = {
  clientName: string;
  invoiceNumber: string;
  amountDue: string;
  /** The admin's message, written for the client. */
  message: string;
  url: string;
};

/** To the client when a proof can't be matched yet. The invoice stays open. */
export default function PaymentProofRejected({ clientName, invoiceNumber, amountDue, message, url }: PaymentProofRejectedProps) {
  return (
    <EmailLayout
      preview={`We couldn't confirm your payment for ${invoiceNumber} yet.`}
      heading="We couldn't confirm your payment yet"
      footerNote="You're getting this because you're a shakilxvs client."
    >
      <P>Hi {clientName}, we checked the proof you sent for invoice {invoiceNumber} and couldn&apos;t match it yet.</P>
      <Quote>{message}</Quote>
      <Facts
        items={[
          ["Invoice", invoiceNumber],
          ["Still due", amountDue],
        ]}
      />
      <Cta href={url}>Send new proof</Cta>
      <Small>If you think this is a mistake, reply to this email and we&apos;ll look again.</Small>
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
