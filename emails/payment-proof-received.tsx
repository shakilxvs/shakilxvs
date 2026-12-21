import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

export type PaymentProofReceivedProps = {
  clientName: string;
  invoiceNumber: string;
  amount: string;
  method: string;
  url: string;
};

/** To the client after they upload payment proof. Verification is manual. */
export default function PaymentProofReceived({ clientName, invoiceNumber, amount, method, url }: PaymentProofReceivedProps) {
  return (
    <EmailLayout
      preview={`We received your payment proof for ${invoiceNumber}. We'll confirm soon.`}
      heading="We received your payment proof"
      footerNote="You're getting this because you're a shakilxvs client."
    >
      <P>
        Thanks, {clientName}. We&apos;ll check the payment against our account and send a receipt once it&apos;s
        verified, usually within one working day.
      </P>
      <Facts
        items={[
          ["Invoice", invoiceNumber],
          ["Amount", amount],
          ["Method", method],
          ["Status", "Waiting for verification"],
        ]}
      />
      <Cta href={url}>View invoice</Cta>
      <Small>Bank and crypto transfers can take a little longer to arrive. Nothing more is needed from you.</Small>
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
