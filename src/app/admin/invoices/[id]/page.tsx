import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead, StatusPill } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { formatMinor, formatPercent } from "@/modules/payments/money";
import { getInvoiceDetail } from "@/modules/payments/queries";
import { activeClientOptions } from "@/modules/payments/service";
import { STATUS_LABELS } from "@/modules/payments/status";
import { InvoiceDoc } from "../invoice-doc";
import { InvoiceForm } from "../invoice-form";
import "../../payments/payments.css";

export const metadata: Metadata = { title: "Invoice" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/invoices/${id}`);
  const d = await getInvoiceDetail(db, id);
  if (!d) notFound();
  const inv = d.invoice;

  if (inv.status === "draft") {
    const clients = await activeClientOptions(db);
    if (!clients.some((c) => c.id === d.client.id)) clients.unshift({ id: d.client.id, name: d.client.name, company: d.client.company, email: d.client.email });
    return (
      <>
        <PageHead title={`${inv.number} (draft)`} lead="Edit freely until you issue it.">
          <Link className="btn bs a-btn" href={`/admin/invoices/${inv.id}/print`}>
            Preview
          </Link>
        </PageHead>
        <InvoiceForm
          clients={clients}
          v={{
            id: inv.id,
            clientId: inv.clientId,
            title: inv.title,
            currency: inv.currency,
            issueDate: inv.issueDate,
            dueDate: inv.dueDate,
            discount: inv.discountMinor ? formatMinor(inv.discountMinor, inv.currency) : "",
            taxRate: inv.taxRateBp ? formatPercent(inv.taxRateBp) : "",
            notes: inv.notes,
            emailCheck: inv.emailCheck,
            items: d.items.map((it) => ({ description: it.description, quantity: String(it.quantity / 100), unit: formatMinor(it.unitMinor, inv.currency) })),
          }}
        />
      </>
    );
  }

  return (
    <>
      <PageHead title={inv.number} lead={<StatusPill status={inv.status} label={STATUS_LABELS[inv.status]} />}>
        <Link className="btn bs a-btn" href={`/admin/invoices/${inv.id}/print`}>
          Print or save PDF
        </Link>
        <Link className="btn bp a-btn" href={`/admin/payments?inv=${inv.id}`}>
          Payments
        </Link>
      </PageHead>
      <p className="a-hint" style={{ margin: "0 0 16px" }}>
        Issued invoices can&apos;t be edited. To change one, void it and issue a new one.
      </p>
      <InvoiceDoc invoice={inv} client={d.client} items={d.items} />
    </>
  );
}
