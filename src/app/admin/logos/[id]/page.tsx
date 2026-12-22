import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetLogo } from "@/modules/showcase/admin";
import { deleteLogo } from "@/modules/showcase/logo-actions";
import { DangerZone } from "@/components/admin/records";
import { LogoForm } from "../logo-form";

export const metadata: Metadata = { title: "Edit client mark" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/logos/${id}`);
  const row = /^[0-9a-f-]{36}$/.test(id) ? await adminGetLogo(db, id) : null;
  if (!row) notFound();
  return (
    <>
      <PageHead title={row.name} lead="A mark in the “Worked with” strip." />
      <LogoForm v={{ id: row.id, name: row.name, href: row.href, logo: row.logo ?? null, visible: row.visible }} />
      <DangerZone
        action={deleteLogo.bind(null, row.id)}
        confirm={`Delete “${row.name}” for good? This can't be undone. Hiding keeps it instead.`}
        blocked={row.visible ? "This mark is on the site. Untick “Show on the site” and save to hide it, then you can delete it." : null}
      />
    </>
  );
}
