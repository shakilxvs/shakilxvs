import { Column, Row, Section, Text } from "@react-email/components";
import { brand } from "./_components/brand";
import { copyFor, defineCopy, paragraphs } from "./_components/copy";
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

/**
 * Editable words (Email → Templates). Placeholders: {name}, {invoice}, {total}, {amount_due},
 * {due_date}, {project}, {issue_date}.
 */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Invoice {invoice}: {total}, due {due_date}" },
    preview: { label: "Preview line", default: "Invoice {invoice}: {amount_due} due {due_date}." },
    greeting: { label: "Greeting", default: "Hi {name}," },
    intro: {
      label: "First paragraph",
      default: "Here is invoice {invoice} for {project}. The summary is below, and the button takes you to the invoice page with the payment details.",
      multiline: true,
    },
    intro_no_project: {
      label: "First paragraph (no project)",
      default: "Here is invoice {invoice}. The summary is below, and the button takes you to the invoice page with the payment details.",
      hint: "When the invoice isn't linked to a project.",
      multiline: true,
    },
    intro_link: {
      label: "First paragraph (pay link only)",
      default: "Here is the payment link for invoice {invoice} ({project}).",
      hint: "The short email with only the amount and the pay button.",
      multiline: true,
    },
    intro_link_no_project: { label: "First paragraph (pay link only, no project)", default: "Here is the payment link for invoice {invoice}.", multiline: true },
    label_amount_due: { label: "Label: amount due", default: "Amount due" },
    label_left_to_pay: { label: "Label: left to pay", default: "Left to pay", hint: "When part of the invoice is already paid." },
    label_due: { label: "Label: due date", default: "Due" },
    issued: { label: "Invoice number and issue date", default: "{invoice}, issued {issue_date}" },
    label_subtotal: { label: "Label: subtotal", default: "Subtotal" },
    label_discount: { label: "Label: discount", default: "Discount" },
    label_tax: { label: "Label: tax", default: "Tax" },
    label_total: { label: "Label: total", default: "Total" },
    button: { label: "Button", default: "Pay invoice" },
    small: {
      label: "Small print",
      default: "Already paid? Upload your payment proof on the invoice page and we'll confirm it within one working day.",
      multiline: true,
    },
    footer_note: { label: "Why they got it", default: "You're getting this because shakilxvs sent you an invoice." },
  },
  ["name", "invoice", "total", "amount_due", "due_date", "project", "issue_date"],
);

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
  const t = copyFor("invoice-issued", TEXT);
  const v = { name: clientName, invoice: invoiceNumber, total, amount_due: due, due_date: dueDate, project: project ?? "", issue_date: issueDate ?? "" };
  const intro = full ? (project ? "intro" : "intro_no_project") : project ? "intro_link" : "intro_link_no_project";
  const leftToPay = t("label_left_to_pay", v);
  return (
    <EmailLayout preview={t("preview", v)} footerNote={t("footer_note", v)}>
      <P>{t("greeting", v)}</P>
      {paragraphs(t(intro, v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      {message ? <Quote>{message}</Quote> : null}

      <Section className="sx-tint" style={{ backgroundColor: brand.tint, borderRadius: "14px", padding: "20px 22px", margin: "4px 0 22px" }}>
        <Row>
          <Column style={{ verticalAlign: "top" }}>
            <Text className="sx-muted" style={muted}>
              {amountDue && amountDue !== total ? leftToPay : t("label_amount_due", v)}
            </Text>
            <Text className="sx-ink" style={{ margin: "2px 0 0", color: brand.ink, fontSize: "28px", lineHeight: "34px", fontWeight: 700, letterSpacing: "-0.02em" }}>
              {due}
            </Text>
          </Column>
          <Column style={{ verticalAlign: "top", textAlign: "right" }}>
            <Text className="sx-muted" style={muted}>
              {t("label_due", v)}
            </Text>
            <Text className="sx-ink" style={{ ...cell, marginTop: "2px", fontSize: "15px", fontWeight: 600 }}>
              {dueDate}
            </Text>
          </Column>
        </Row>
        <Row>
          <Column style={{ paddingTop: "10px" }}>
            <Text className="sx-muted" style={muted}>
              {issueDate ? t("issued", v) : invoiceNumber}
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
            {subtotal && subtotal !== total ? <Amount label={t("label_subtotal", v)} value={subtotal} /> : null}
            {discount ? <Amount label={t("label_discount", v)} value={discount} /> : null}
            {tax ? <Amount label={t("label_tax", v)} value={tax} /> : null}
            <Amount label={t("label_total", v)} value={total} strong />
            {amountDue && amountDue !== total ? <Amount label={leftToPay} value={amountDue} strong /> : null}
          </Section>
        </Section>
      ) : null}

      <Cta href={url}>{t("button", v)}</Cta>
      <RawLink href={url} />
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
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
