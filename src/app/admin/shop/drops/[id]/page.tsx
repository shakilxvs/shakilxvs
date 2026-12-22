import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetDrop } from "@/modules/shop/admin";
import { dropNumber } from "@/modules/shop/display";
import { DropForm } from "../../_components/drop-form";

export const metadata: Metadata = { title: "Edit Drop" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/shop/drops/${id}`);
  const d = await adminGetDrop(db, id);
  if (!d) notFound();
  return (
    <>
      <PageHead title={`${dropNumber(d.number)}: ${d.name}`} lead={`/shop/drops/${d.slug}`} />
      <DropForm
        key={d.updatedAt.toISOString()}
        v={{ id: d.id, status: d.status, updatedAt: fmtDate(d.updatedAt, true), name: d.name, slug: d.slug, number: d.number, releasedOn: d.releasedOn ?? "", story: d.story }}
      />
    </>
  );
}
