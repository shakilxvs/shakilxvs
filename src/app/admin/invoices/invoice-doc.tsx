import { SITE } from "@/lib/site";
import { fmtDay } from "@/modules/payments/format";
import { amountDue, formatMoney, formatPercent, formatQuantity, type Currency } from "@/modules/payments/money";
import { payUrl } from "@/modules/payments/notify";
import { STATUS_LABELS, type InvoiceStatus } from "@/modules/payments/status";

type Doc = {
  invoice: {
    number: string;
    ref: string;
    title: string;
    status: InvoiceStatus;
    currency: Currency;
    issueDate: string;
    dueDate: string;
    subtotalMinor: number;
    discountMinor: number;
    taxRateBp: number;
    taxMinor: number;
    totalMinor: number;
    paidMinor: number;
    notes: string;
  };
  client: { name: string; company: string; email: string; address: string; country: string };
  items: { id: string; description: string; quantity: number; unitMinor: number; amountMinor: number }[];
};

/** The invoice as a printable document (admin view and print/PDF). */
export function InvoiceDoc({ invoice: inv, client, items }: Doc) {
  const due = amountDue(inv.totalMinor, inv.paidMinor);
  const m = (n: number) => formatMoney(n, inv.currency);
  return (
    <article className="p-doc" aria-label={`Invoice ${inv.number}`}>
      <div className="p-doc-top">
        <div>
          <h1>Invoice</h1>
          <p style={{ margin: "4px 0 0", fontWeight: 600 }}>{inv.number}</p>
          {inv.status === "draft" || inv.status === "void" ? <p style={{ margin: "4px 0 0", color: "#b00" }}>{STATUS_LABELS[inv.status].toUpperCase()}</p> : null}
        </div>
        <div style={{ textAlign: "right" }}>
          <strong style={{ fontSize: 18 }}>{SITE.name}</strong>
          <br />
          {SITE.location.city}, {SITE.location.country}
          <br />
          {SITE.email}
        </div>
      </div>
      <div className="p-doc-meta">
        <div>
          <b>Billed to</b>
          {client.name}
          {client.company ? (
            <>
              <br />
              {client.company}
            </>
          ) : null}
          <br />
          {client.email}
          {client.address ? (
            <>
              <br />
              <span style={{ whiteSpace: "pre-line" }}>{client.address}</span>
            </>
          ) : null}
          {client.country ? (
            <>
              <br />
              {client.country}
            </>
          ) : null}
        </div>
        <div>
          <b>Issued</b>
          {fmtDay(inv.issueDate)}
          <br />
          <br />
          <b>Due</b>
          {fmtDay(inv.dueDate)}
        </div>
        <div>
          <b>Amount due</b>
          <span style={{ fontSize: 20, fontWeight: 700 }}>{m(inv.status === "void" ? 0 : due)}</span>
          {inv.title ? (
            <>
              <br />
              <br />
              <b>For</b>
              {inv.title}
            </>
          ) : null}
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Description</th>
            <th style={{ textAlign: "right" }}>Qty</th>
            <th style={{ textAlign: "right" }}>Unit price</th>
            <th style={{ textAlign: "right" }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id}>
              <td style={{ whiteSpace: "pre-line" }}>{it.description}</td>
              <td style={{ textAlign: "right" }}>{formatQuantity(it.quantity)}</td>
              <td style={{ textAlign: "right" }}>{m(it.unitMinor)}</td>
              <td style={{ textAlign: "right" }}>{m(it.amountMinor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="p-totals">
        <dt>Subtotal</dt>
        <dd>{m(inv.subtotalMinor)}</dd>
        {inv.discountMinor ? (
          <>
            <dt>Discount</dt>
            <dd>−{m(inv.discountMinor)}</dd>
          </>
        ) : null}
        {inv.taxMinor ? (
          <>
            <dt>Tax ({formatPercent(inv.taxRateBp)}%)</dt>
            <dd>{m(inv.taxMinor)}</dd>
          </>
        ) : null}
        <dt className="p-grand">Total</dt>
        <dd className="p-grand">{m(inv.totalMinor)}</dd>
        {inv.paidMinor ? (
          <>
            <dt>Paid</dt>
            <dd>−{m(inv.paidMinor)}</dd>
            <dt className="p-grand">Balance due</dt>
            <dd className="p-grand">{m(due)}</dd>
          </>
        ) : null}
      </dl>
      {inv.notes ? <p style={{ marginTop: 28, whiteSpace: "pre-wrap" }}>{inv.notes}</p> : null}
      {inv.status !== "draft" && inv.status !== "void" && due > 0 ? (
        <p style={{ marginTop: 28 }}>
          <b>Pay online:</b> {payUrl(inv.ref)}
          <br />
          Use <b>{inv.number}</b> as the payment reference.
        </p>
      ) : null}
    </article>
  );
}
