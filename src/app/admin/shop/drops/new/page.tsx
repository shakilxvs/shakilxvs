import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { DropForm } from "../../_components/drop-form";

export const metadata: Metadata = { title: "New Drop" };

export default async function Page() {
  await requireAdmin("/admin/shop/drops/new");
  return (
    <>
      <PageHead title="New Drop" lead="Starts as a draft. Publish when it is ready." />
      <DropForm v={{ id: "", name: "", slug: "", number: 1, releasedOn: "", story: "" }} />
    </>
  );
}
