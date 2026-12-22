import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead, StatusPill } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { DangerZone, InlineAction } from "@/components/admin/records";
import { deleteDraftInvoice, duplicateInvoice } from "@/modules/payments/record-actions";
import { formatMinor, formatPercent } from "@/modules/payments/money";
import { getInvoiceDetail } from "@/modules/payments/queries";
import { activeClientOptions } from "@/modules/payments/service";
import { STATUS_LABELS } from "@/modules/payments/status";
import { InvoiceDoc } from "../invoice-doc";
import { InvoiceForm } from "../invoice-form";
import "../../payments/payments.css";

export const metadata: Metadata = { title: "Invoice" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const copied = (await searchParams).copied === "1";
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
          <InlineAction action={duplicateInvoice.bind(null, inv.id)} label="Duplicate" />
        </PageHead>
        {copied ? (
          <p className="a-banner" role="status" data-tone="ok" style={{ margin: "0 0 16px" }}>
            New draft copied, dated today. Check it, then issue it when ready.
          </p>
        ) : null}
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
        <DangerZone
          action={deleteDraftInvoice.bind(null, inv.id)}
          label="Delete draft"
          confirm={`Delete draft ${inv.number} for good? It was never sent. This can't be undone.`}
          hint="Drafts were never sent, so they can be deleted. Issued invoices are kept and can only be voided."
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
        <InlineAction action={duplicateInvoice.bind(null, inv.id)} label="Duplicate as draft" />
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
