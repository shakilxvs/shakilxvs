import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

export type InvoiceReminderProps = {
  clientName: string;
  invoiceNumber: string;
  amountDue: string;
  dueDate: string;
  overdue: boolean;
  url: string;
};

/** Friendly reminder for an open invoice (daily overdue check, or the admin's button). */
export default function InvoiceReminder({ clientName, invoiceNumber, amountDue, dueDate, overdue, url }: InvoiceReminderProps) {
  return (
    <EmailLayout
      preview={`Invoice ${invoiceNumber}: ${amountDue} ${overdue ? "was due" : "is due"} ${dueDate}.`}
      heading={overdue ? `Invoice ${invoiceNumber} is overdue` : `A reminder about invoice ${invoiceNumber}`}
      footerNote="You're getting this because you're a shakilxvs client."
    >
      <P>
        Hi {clientName}, a quick reminder that invoice {invoiceNumber} {overdue ? "was due" : "is due"} on {dueDate}. Payment details and the upload
        for your payment proof are on the invoice page.
      </P>
      <Facts
        items={[
          ["Invoice", invoiceNumber],
          ["Amount due", amountDue],
          ["Due", dueDate],
        ]}
      />
      <Cta href={url}>View and pay</Cta>
      <Small>Already paid? Upload your proof on the invoice page, or reply to this email, and ignore this reminder.</Small>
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
