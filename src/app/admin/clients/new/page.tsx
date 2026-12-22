import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { getInquiryForClient, inquiryOptions } from "@/modules/payments/queries";
import { ClientForm } from "../client-form";

export const metadata: Metadata = { title: "New client" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/clients/new");
  const sp = await searchParams;
  const from = typeof sp.inquiry === "string" ? await getInquiryForClient(db, sp.inquiry) : null;
  const options = await inquiryOptions(db);
  return (
    <>
      <PageHead title="New client" lead={from ? `Filled in from inquiry ${from.ref}. Check the details.` : "Add who you bill."} />
      <ClientForm
        inquiries={options.map((i) => ({ id: i.id, label: `${i.ref} · ${i.name}${i.company ? ` (${i.company})` : ""}` }))}
        v={{
          id: "",
          name: from?.name ?? "",
          company: from?.company ?? "",
          email: from?.email ?? "",
          phone: "",
          country: "",
          address: "",
          notes: "",
          inquiryId: from?.id ?? "",
        }}
      />
    </>
  );
}
