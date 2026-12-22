import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { JOB_STATUSES } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { adminFormOptions } from "@/modules/recruitment/applications-admin";
import { DEPARTMENTS, HIRING_STEPS } from "@/modules/recruitment/content";
import { JobForm } from "../job-form";

export const metadata: Metadata = { title: "New role" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/jobs/new");
  const formOptions = (await adminFormOptions(db)).map((f) => ({ value: f.id, label: f.name }));
  return (
    <>
      <PageHead title="New role" lead="Starts as a draft. Publish when it is ready to take applications." />
      <JobForm
        departments={DEPARTMENTS.map((d) => ({ value: d.slug, label: d.name }))}
        statuses={JOB_STATUSES}
        forms={formOptions}
        v={{
          id: "",
          title: "",
          slug: "",
          department: DEPARTMENTS[0].slug,
          location: "Remote",
          remote: "remote",
          employmentType: "FULL_TIME",
          summary: "",
          responsibilities: [],
          requirements: [],
          niceToHave: [],
          offer: [],
          process: HIRING_STEPS.map((s) => ({ ...s })),
          pay: "",
          postedOn: "",
          validThrough: "",
          sample: false,
          formId: "",
        }}
      />
    </>
  );
}
