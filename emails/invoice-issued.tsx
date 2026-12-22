import { Column, Row, Section, Text } from "@react-email/components";
import { brand } from "./_components/brand";
import { Cta, EmailLayout, Facts, P, Small } from "./_components/layout";

export type InvoiceLine = { description: string; amount: string };

export type InvoiceIssuedProps = {
  clientName: string;
  invoiceNumber: string;
  /** Pre-formatted with currency, e.g. "USD 2,400.00". */
  total: string;
  dueDate: string;
  project?: string;
  lines?: readonly InvoiceLine[];
  url: string;
};

/** New invoice. Payment is manual (bank, Payoneer, Wise, crypto): the link shows methods and takes the proof. */
export default function InvoiceIssued({ clientName, invoiceNumber, total, dueDate, project, lines, url }: InvoiceIssuedProps) {
  return (
    <EmailLayout
      preview={`Invoice ${invoiceNumber} for ${total}, due ${dueDate}.`}
      heading={`Invoice ${invoiceNumber}`}
      footerNote="You're getting this because you're a shakilxvs client."
    >
      <P>Hi {clientName}, here is your invoice. Payment methods and the upload for your payment proof are on the invoice page.</P>
      <Facts
        items={[
          ["Invoice", invoiceNumber],
          ["Project", project],
          ["Total", total],
          ["Due", dueDate],
        ]}
      />
      {lines && lines.length > 0 ? (
        <Section style={{ margin: "0 0 20px" }}>
          {lines.map((line, i) => (
            <Row key={`${line.description}-${i}`} style={{ borderBottom: `1px solid ${brand.line}` }}>
              <Column style={{ padding: "8px 0" }}>
                <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "14px", lineHeight: "20px" }}>{line.description}</Text>
              </Column>
              <Column style={{ padding: "8px 0", textAlign: "right", width: "35%" }}>
                <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "14px", lineHeight: "20px" }}>{line.amount}</Text>
              </Column>
            </Row>
          ))}
        </Section>
      ) : null}
      <Cta href={url}>View and pay invoice</Cta>
      <Small>Already paid? Upload your proof on the invoice page and we&apos;ll confirm within one working day.</Small>
    </EmailLayout>
  );
}

InvoiceIssued.PreviewProps = {
  clientName: "Ayesha",
  invoiceNumber: "INV-2026-031",
  total: "USD 2,400.00",
  dueDate: "5 Jan 2027",
  project: "Northwind customer portal",
  lines: [
    { description: "Design sprint (milestone 1)", amount: "USD 1,600.00" },
    { description: "Prototype build", amount: "USD 800.00" },
  ],
  url: "https://shakilxvs.com/portal/invoices/INV-2026-031",
} satisfies InvoiceIssuedProps;
