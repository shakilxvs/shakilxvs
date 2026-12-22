import { Column, Row, Section, Text } from "@react-email/components";
import { brand } from "./_components/brand";
import { Cta, EmailLayout, P, Quote, RawLink, Small } from "./_components/layout";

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
  issueDate?: string;
  subtotal?: string;
  /** "– USD 100.00" style values are formatted by the caller. */
  discount?: string;
  tax?: string;
  /** What is left to pay, when part is already paid. */
  amountDue?: string;
  /** A short personal note from the sender, shown above the summary. */
  message?: string;
  /** "link": a short email with the amount and the pay button, no line items. */
  mode?: "invoice" | "link";
};

const cell = { margin: 0, color: brand.ink, fontSize: "14px", lineHeight: "21px" } as const;
const muted = { ...cell, color: brand.muted, fontSize: "13px" } as const;

function Amount({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <Row>
      <Column style={{ padding: "3px 0" }}>
        <Text className={strong ? "sx-ink" : "sx-muted"} style={strong ? { ...cell, fontWeight: 700 } : muted}>
          {label}
        </Text>
      </Column>
      <Column style={{ padding: "3px 0", textAlign: "right" }}>
        <Text className="sx-ink" style={strong ? { ...cell, fontWeight: 700 } : cell}>
          {value}
        </Text>
      </Column>
    </Row>
  );
}

/**
 * A new invoice (or its pay link): who it's for, an inline summary and a "Pay invoice" button.
 * Payment is manual (bank, Payoneer, Wise, crypto): the pay page shows the methods and takes the
 * proof, and only an admin's check marks it paid.
 */
export default function InvoiceIssued(props: InvoiceIssuedProps) {
  const { clientName, invoiceNumber, total, dueDate, project, lines, url, issueDate, subtotal, discount, tax, amountDue, message, mode = "invoice" } = props;
  const due = amountDue ?? total;
  const full = mode === "invoice";
  return (
    <EmailLayout preview={`Invoice ${invoiceNumber}: ${due} due ${dueDate}.`} footerNote="You're getting this because shakilxvs sent you an invoice.">
      <P>Hi {clientName},</P>
      <P>
        {full
          ? `Here is invoice ${invoiceNumber}${project ? ` for ${project}` : ""}. The summary is below, and the button takes you to the invoice page with the payment details.`
          : `Here is the payment link for invoice ${invoiceNumber}${project ? ` (${project})` : ""}.`}
      </P>
      {message ? <Quote>{message}</Quote> : null}

      <Section className="sx-tint" style={{ backgroundColor: brand.tint, borderRadius: "14px", padding: "20px 22px", margin: "4px 0 22px" }}>
        <Row>
          <Column style={{ verticalAlign: "top" }}>
            <Text className="sx-muted" style={muted}>
              {amountDue && amountDue !== total ? "Left to pay" : "Amount due"}
            </Text>
            <Text className="sx-ink" style={{ margin: "2px 0 0", color: brand.ink, fontSize: "28px", lineHeight: "34px", fontWeight: 700, letterSpacing: "-0.02em" }}>
              {due}
            </Text>
          </Column>
          <Column style={{ verticalAlign: "top", textAlign: "right" }}>
            <Text className="sx-muted" style={muted}>
              Due
            </Text>
            <Text className="sx-ink" style={{ ...cell, marginTop: "2px", fontSize: "15px", fontWeight: 600 }}>
              {dueDate}
            </Text>
          </Column>
        </Row>
        <Row>
          <Column style={{ paddingTop: "10px" }}>
            <Text className="sx-muted" style={muted}>
              {invoiceNumber}
              {issueDate ? `, issued ${issueDate}` : ""}
            </Text>
          </Column>
        </Row>
      </Section>

      {full && lines && lines.length > 0 ? (
        <Section style={{ margin: "0 0 22px" }}>
          {lines.map((line, i) => (
            <Row key={`${line.description}-${i}`} className="sx-rule" style={{ borderBottom: `1px solid ${brand.line}` }}>
              <Column style={{ padding: "10px 12px 10px 0", verticalAlign: "top" }}>
                <Text className="sx-ink" style={cell}>
                  {line.description}
                </Text>
              </Column>
              <Column style={{ padding: "10px 0", textAlign: "right", width: "36%", verticalAlign: "top" }}>
                <Text className="sx-ink" style={cell}>
                  {line.amount}
                </Text>
              </Column>
            </Row>
          ))}
          <Section style={{ paddingTop: "8px" }}>
            {subtotal && subtotal !== total ? <Amount label="Subtotal" value={subtotal} /> : null}
            {discount ? <Amount label="Discount" value={discount} /> : null}
            {tax ? <Amount label="Tax" value={tax} /> : null}
            <Amount label="Total" value={total} strong />
            {amountDue && amountDue !== total ? <Amount label="Left to pay" value={amountDue} strong /> : null}
          </Section>
        </Section>
      ) : null}

      <Cta href={url}>Pay invoice</Cta>
      <RawLink href={url} />
      <Small>Already paid? Upload your payment proof on the invoice page and we&apos;ll confirm it within one working day.</Small>
    </EmailLayout>
  );
}

InvoiceIssued.PreviewProps = {
  clientName: "Ayesha",
  invoiceNumber: "INV-2026-031",
  total: "USD 2,592.00",
  subtotal: "USD 2,400.00",
  tax: "USD 192.00",
  dueDate: "5 Jan 2027",
  issueDate: "22 Dec 2026",
  project: "Northwind customer portal",
  lines: [
    { description: "Design sprint (milestone 1)", amount: "USD 1,600.00" },
    { description: "Prototype build", amount: "USD 800.00" },
  ],
  message: "Thanks for a great first sprint. Milestone 2 starts on Monday.",
  url: "https://shakilxvs.com/pay/INV-2026-031",
} satisfies InvoiceIssuedProps;
