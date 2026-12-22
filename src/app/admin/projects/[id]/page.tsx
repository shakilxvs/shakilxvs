import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetProject, adminPracticeOptions } from "@/modules/projects/admin";
import { ProjectForm } from "../project-form";

export const metadata: Metadata = { title: "Edit project" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/projects/${id}`);
  const r = await adminGetProject(db, id);
  if (!r) notFound();
  const practices = await adminPracticeOptions(db, r.practice);
  return (
    <>
      <PageHead title={r.title} lead={`/work/${r.slug}`} />
      <ProjectForm
        key={r.updatedAt.toISOString()}
        practices={practices}
        v={{
          id: r.id,
          seo: r.seo,
          status: r.status,
          updatedAt: fmtDate(r.updatedAt, true),
          title: r.title,
          slug: r.slug,
          client: r.client,
          practice: r.practice,
          industry: r.industry,
          summary: r.summary,
          body: r.body,
          stack: r.stack,
          tags: r.tags,
          image: r.image,
          liveUrl: r.liveUrl ?? "",
          role: r.role,
          challenges: r.challenges,
          solutions: r.solutions,
          gallery: r.gallery,
          repoUrl: r.repoUrl ?? "",
          projectState: r.projectState ?? "",
          relatedServices: r.relatedServices,
          featured: r.featured,
          studioTag: r.studioTag,
          showStudioTag: r.showStudioTag,
          needsReview: r.needsReview,
        }}
      />
    </>
  );
}
