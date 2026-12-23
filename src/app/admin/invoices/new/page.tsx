import type { Metadata } from "next";
import { EmptyState, PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { activeClientOptions } from "@/modules/payments/service";
import { dhakaDay } from "@/lib/format";
import { InvoiceForm } from "../invoice-form";
import "../../payments/payments.css";

export const metadata: Metadata = { title: "New invoice" };

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/invoices/new");
  const sp = await searchParams;
  const clientId = typeof sp.client === "string" ? sp.client : "";
  const clients = await activeClientOptions(db);
  const today = dhakaDay();
  return (
    <>
      <PageHead title="New invoice" lead="Starts as a draft. Issue it to email the client the pay link." />
      {clients.length ? (
        <InvoiceForm
          clients={clients}
          v={{
            id: "",
            clientId: clients.some((c) => c.id === clientId) ? clientId : "",
            title: "",
            currency: "USD",
            issueDate: today,
            dueDate: addDays(today, 14),
            discount: "",
            taxRate: "",
            notes: "",
            emailCheck: false,
            items: [],
          }}
        />
      ) : (
        <section className="a-card">
          <EmptyState icon="building" href="/admin/clients/new" cta="Add a client" primary>
            Invoices are billed to a client. Add one first.
          </EmptyState>
        </section>
      )}
    </>
  );
}
