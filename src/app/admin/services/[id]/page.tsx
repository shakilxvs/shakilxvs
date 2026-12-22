import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminProjectOptions } from "@/modules/projects/admin";
import { adminGetService } from "@/modules/services/admin";
import { ServiceForm } from "../service-form";

export const metadata: Metadata = { title: "Edit service" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/services/${id}`);
  const r = await adminGetService(db, id);
  if (!r) notFound();
  const projects = await adminProjectOptions(db);
  return (
    <>
      <PageHead title={r.name} lead={`/services/${r.slug}`} />
      <ServiceForm
        key={r.updatedAt.toISOString()}
        projects={projects}
        v={{
          id: r.id,
          status: r.status,
          updatedAt: fmtDate(r.updatedAt, true),
          name: r.name,
          slug: r.slug,
          pastel: r.pastel,
          short: r.short,
          headline: r.headline,
          lead: r.lead,
          includes: r.includes,
          deliverables: r.deliverables,
          tools: r.tools,
          serviceTypes: r.serviceTypes,
          category: r.category,
          image: r.image,
          faqs: r.faqs,
          relatedProjects: r.relatedProjects,
          seo: r.seo,
        }}
      />
    </>
  );
}
