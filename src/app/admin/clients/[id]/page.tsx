import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead, StatusPill } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { fmtDay } from "@/modules/payments/format";
import { formatMoney } from "@/modules/payments/money";
import { getClient, inquiryOptions, listInvoices } from "@/modules/payments/queries";
import { STATUS_LABELS } from "@/modules/payments/status";
import { ArchiveClient, ClientForm } from "../client-form";
import "../../inquiries/inquiries.css";

export const metadata: Metadata = { title: "Client" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/clients/${id}`);
  const row = await getClient(db, id);
  if (!row) notFound();
  const c = row.client;
  const [invoices, options] = await Promise.all([listInvoices(db, { clientId: c.id }), inquiryOptions(db)]);
  if (c.inquiryId && !options.some((o) => o.id === c.inquiryId) && row.inquiryRef) {
    options.push({ id: c.inquiryId, ref: row.inquiryRef, name: row.inquiryName ?? "", company: "", email: "" });
  }
  return (
    <>
      <PageHead title={c.name} lead={[c.company, c.email].filter(Boolean).join(" · ")}>
        <Link className="btn bs a-btn" href="/admin/clients">
          All clients
        </Link>
        {!c.archivedAt ? (
          <Link className="btn bp a-btn" href={`/admin/invoices/new?client=${c.id}`}>
            New invoice
          </Link>
        ) : null}
      </PageHead>
      {c.archivedAt ? (
        <p className="a-banner" data-tone="error" style={{ margin: "0 0 16px" }}>
          Archived. Restore the client to bill them again.
        </p>
      ) : null}
      <section className="a-card" aria-labelledby="cl-inv" style={{ marginBottom: 20 }}>
        <div className="a-card-h">
          <h2 id="cl-inv">Invoices</h2>
        </div>
        {invoices.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Amount</th>
                  <th>Due</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={r.status === "draft" ? `/admin/invoices/${r.id}` : `/admin/payments?inv=${r.id}`}>{r.number}</Link>
                      {r.title ? <span className="a-sub">{r.title}</span> : null}
                    </td>
                    <td>{formatMoney(r.totalMinor, r.currency)}</td>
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
          <p className="a-msg a-hint">No invoices yet.</p>
        )}
      </section>
      <ClientForm
        inquiries={options.map((i) => ({ id: i.id, label: `${i.ref} · ${i.name}${i.company ? ` (${i.company})` : ""}` }))}
        v={{
          id: c.id,
          name: c.name,
          company: c.company,
          email: c.email,
          phone: c.phone,
          country: c.country,
          address: c.address,
          notes: c.notes,
          inquiryId: c.inquiryId ?? "",
        }}
      />
      <div style={{ maxWidth: 320, marginTop: 20 }}>
        <ArchiveClient id={c.id} archived={Boolean(c.archivedAt)} />
      </div>
    </>
  );
}
