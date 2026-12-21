import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/modules/admin/context";
import { getInvoiceDetail } from "@/modules/payments/queries";
import { InvoiceDoc } from "../../invoice-doc";
import { PrintButton } from "./print-button";
import "../../../payments/payments.css";

export const metadata: Metadata = { title: "Print invoice" };

/** A clean, print-ready page: the console chrome is hidden by print CSS. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/invoices/${id}/print`);
  const d = await getInvoiceDetail(db, id);
  if (!d) notFound();
  return (
    <>
      <div className="p-noprint" style={{ display: "flex", gap: 10, justifyContent: "space-between", flexWrap: "wrap", marginBottom: 20 }}>
        <Link className="btn bs a-btn" href={`/admin/invoices/${d.invoice.id}`}>
          Back
        </Link>
        <PrintButton />
      </div>
      <InvoiceDoc invoice={d.invoice} client={d.client} items={d.items} />
    </>
  );
}
