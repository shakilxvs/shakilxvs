import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminPracticeOptions } from "@/modules/projects/admin";
import { ProjectForm } from "../project-form";

export const metadata: Metadata = { title: "New project" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/projects/new");
  const practices = await adminPracticeOptions(db);
  return (
    <>
      <PageHead title="New project" lead="Starts as a draft. Publish when it is ready." />
      <ProjectForm
        practices={practices}
        v={{
          id: "",
          title: "",
          slug: "",
          client: "",
          practice: practices[0]?.value ?? "",
          industry: "",
          summary: "",
          body: "",
          stack: [],
          tags: [],
          image: null,
          liveUrl: "",
          role: "",
          challenges: "",
          solutions: "",
          gallery: [],
          repoUrl: "",
          projectState: "",
          relatedServices: [],
          featured: false,
          studioTag: "",
          showStudioTag: true,
          needsReview: false,
        }}
      />
    </>
  );
}
