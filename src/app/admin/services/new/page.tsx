import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminProjectOptions } from "@/modules/projects/admin";
import { ServiceForm } from "../service-form";

export const metadata: Metadata = { title: "New service" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/services/new");
  const projects = await adminProjectOptions(db);
  return (
    <>
      <PageHead title="New service" lead="Starts as a draft. Publish when it is ready." />
      <ServiceForm
        projects={projects}
        v={{ id: "", name: "", slug: "", pastel: 1, short: "", headline: "", lead: "", includes: [], deliverables: [], tools: [], serviceTypes: [], category: "", image: null, faqs: [], relatedProjects: [] }}
      />
    </>
  );
}
