import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { LogoForm } from "../logo-form";

export const metadata: Metadata = { title: "New client mark" };

export default async function Page() {
  await requireAdmin("/admin/logos/new");
  return (
    <>
      <PageHead title="New client mark" lead="Only clients we have really worked with." />
      <LogoForm v={{ id: "", name: "", href: "", logo: null, visible: true }} />
    </>
  );
}
