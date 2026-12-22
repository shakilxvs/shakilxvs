import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { DEFAULT_FIELDS } from "@/modules/recruitment/form-schema";
import { FormBuilder } from "../form-builder";
import "../../jobs/careers.css";

export const metadata: Metadata = { title: "New application form" };

export default async function Page() {
  await requireAdmin("/admin/forms/new");
  return (
    <>
      <PageHead title="New application form" lead="Starts from the default questions. Roles usually get their form from their own Application form tab.">
        <Link className="btn bs a-btn" href="/admin/forms">
          Back to forms
        </Link>
      </PageHead>
      <FormBuilder formId={null} name="" description="" fields={DEFAULT_FIELDS.map((f) => ({ ...f }))} />
    </>
  );
}
