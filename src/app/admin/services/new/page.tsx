import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { ServiceForm } from "../service-form";

export const metadata: Metadata = { title: "New service" };

export default async function Page() {
  await requireAdmin("/admin/services/new");
  return (
    <>
      <PageHead title="New service" lead="Starts as a draft. Publish when it is ready." />
      <ServiceForm
        v={{ id: "", name: "", slug: "", pastel: 1, short: "", headline: "", lead: "", includes: [], deliverables: [], tools: [], serviceTypes: [] }}
      />
    </>
  );
}
