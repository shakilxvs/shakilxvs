import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { DEPARTMENTS, HIRING_STEPS } from "@/modules/recruitment/content";
import { RoleEditor } from "../role-editor";
import "../careers.css";

export const metadata: Metadata = { title: "New role" };

export default async function Page() {
  await requireAdmin("/admin/jobs/new");
  return (
    <>
      <PageHead title="New role" lead="Starts as a draft with the Standard application form. Open it when it is ready to take applications." />
      <RoleEditor
        initialTab="details"
        departments={DEPARTMENTS.map((d) => ({ value: d.slug, label: d.name }))}
        form={{ id: null, fields: [], isDefault: true, sharedWith: [] }}
        sources={[]}
        applicants={{ total: 0, stages: {}, recent: [] }}
        checklist={[]}
        labels={{}}
        v={{
          id: "",
          title: "",
          slug: "",
          department: DEPARTMENTS[0].slug,
          location: "Remote",
          remote: "remote",
          employmentType: "FULL_TIME",
          summary: "",
          description: "",
          responsibilities: [],
          requirements: [],
          niceToHave: [],
          offer: [],
          process: HIRING_STEPS.map((s) => ({ ...s })),
          pay: "",
          postedOn: "",
          validThrough: "",
          sample: false,
        }}
      />
    </>
  );
}
