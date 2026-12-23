import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHead, StatusPill, ListCapNote } from "@/components/admin/ui";
import { pastel } from "@/components/ui/pastel";
import { requireAdmin } from "@/modules/admin/context";
import { fmtDay } from "@/lib/format";
import { CURRENCIES, formatMoney } from "@/modules/payments/money";
import { INVOICE_FILTERS, countInvoices, listInvoices, paymentTotals, type InvoiceFilter } from "@/modules/payments/queries";
import { STATUS_LABELS } from "@/modules/payments/status";
import { InvoicePanel } from "./panel";
import "../inquiries/inquiries.css";
import "./payments.css";

export const metadata: Metadata = { title: "Invoices and payments" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const FILTER_LABELS: Record<InvoiceFilter, string> = { all: "All", awaiting: "Awaiting", unpaid: "Unpaid", paid: "Paid", draft: "Drafts", void: "Void" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/payments");
  const sp = await searchParams;
  const rawFilter = one(sp.filter);
  const filter: InvoiceFilter = INVOICE_FILTERS.includes(rawFilter as InvoiceFilter) ? (rawFilter as InvoiceFilter) : "all";
  const q = one(sp.q).trim().slice(0, 80);
  const sel = one(sp.inv);

  const [rows, counts, totals] = await Promise.all([listInvoices(db, { filter, q }), countInvoices(db), paymentTotals(db)]);

  const href = (p: { filter?: string; inv?: string }) => {
    const u = new URLSearchParams();
    const f = p.filter ?? filter;
    if (f !== "all") u.set("filter", f);
    if (q) u.set("q", q);
    if (p.inv) u.set("inv", p.inv);
    const s = u.toString();
    return s ? `/admin/payments?${s}` : "/admin/payments";
  };
  const money = (by: Record<string, number>) => {
    const parts = CURRENCIES.filter((c) => by[c]).map((c) => formatMoney(by[c] ?? 0, c));
    return parts.length ? parts : ["0.00"];
  };
  const outstanding = money(totals.outstanding);
  const last30 = money(totals.last30);

  return (
    <>
      <PageHead title="Invoices and payments" lead="Issue invoices, check proofs and record what arrived.">
        <Link className="btn bs a-btn" href="/admin/clients">
          Clients
        </Link>
        <Link className="btn bs a-btn" href="/admin/payments/methods">
          Payment methods
        </Link>
        <Link className="btn bp a-btn" href="/admin/invoices/new">
          New invoice
        </Link>
      </PageHead>

      <p className="p-rule pastel" style={pastel(2)}>
        <strong>A proof is a claim, not a payment.</strong>
        <span>Nothing is marked paid until you confirm.</span>
      </p>

      <dl className="p-stats" aria-label="Totals">
        <div className="p-stat">
          <dt>Outstanding</dt>
          <dd>
            {outstanding[0]}
            {outstanding[1] ? <small>{outstanding[1]}</small> : null}
          </dd>
        </div>
        <div className="p-stat">
          <dt>Proofs waiting</dt>
          <dd>{totals.pendingProofs}</dd>
        </div>
        <div className="p-stat">
          <dt>Overdue invoices</dt>
          <dd>{counts.overdue}</dd>
        </div>
        <div className="p-stat">
          <dt>Received, last 30 days</dt>
          <dd>
            {last30[0]}
            {last30[1] ? <small>{last30[1]}</small> : null}
          </dd>
        </div>
      </dl>

      <div className="a-filters">
        <nav className="seg" aria-label="Filter invoices">
          {INVOICE_FILTERS.map((f) => (
            <Link
              key={f}
              className="sg"
              href={href({ filter: f })}
              aria-current={filter === f ? "page" : undefined}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}
            >
              {FILTER_LABELS[f]}
              <span className="a-hint">{counts[f]}</span>
            </Link>
          ))}
        </nav>
        <form role="search" action="/admin/payments" style={{ display: "flex", gap: 8, flex: "1 1 260px" }}>
          {filter !== "all" ? <input type="hidden" name="filter" value={filter} /> : null}
          <input
            className="input"
            type="search"
            name="q"
            defaultValue={q}
            aria-label="Search invoices"
            placeholder="Number, client or title"
            maxLength={80}
            style={{ flex: 1, minWidth: 0 }}
          />
          <button type="submit" className="btn bs a-btn">
            Search
          </button>
        </form>
      </div>

      <div className="p-split" data-open={sel ? "true" : "false"}>
        <ListCapNote shown={rows.length} />
        <section className="a-card" aria-label="Invoices">
          {rows.length ? (
            <div className="a-tbl-wrap">
              <table className="a-tbl">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Client</th>
                    <th className="p-num">Amount</th>
                    <th>Due</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} aria-current={sel === r.id ? "true" : undefined}>
                      <td>
                        <Link href={href({ inv: r.id })} scroll={false}>
                          {r.number}
                        </Link>
                        {r.title ? <span className="a-sub">{r.title}</span> : null}
                      </td>
                      <td>
                        {r.clientName}
                        {r.clientCompany ? <span className="a-sub">{r.clientCompany}</span> : null}
                      </td>
                      <td className="p-num">{formatMoney(r.totalMinor, r.currency)}</td>
                      <td>{fmtDay(r.dueDate)}</td>
                      <td>
                        <StatusPill status={r.status} label={STATUS_LABELS[r.status]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={q ? "search" : counts.all ? "filter" : "receipt"} href={q ? href({}) : undefined} cta="Clear search">
              {q ? `No invoices match “${q}”.` : counts.all ? "No invoices in this view." : "No invoices yet. Add a client, then issue the first invoice."}
            </EmptyState>
          )}
        </section>
        {sel ? <InvoicePanel db={db} id={sel} closeHref={href({})} /> : null}
      </div>
    </>
  );
}
