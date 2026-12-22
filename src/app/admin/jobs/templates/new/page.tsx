import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminCopySources, copySourceOptions } from "@/modules/recruitment/applications-admin";
import { getStrings } from "@/modules/site/site-queries";
import { pick } from "@/modules/site/strings";
import { FormBuilder } from "../../../forms/form-builder";
import "../../careers.css";

export const metadata: Metadata = { title: "New form template" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/jobs/templates/new");
  const [sources, strings] = await Promise.all([adminCopySources(db), getStrings()]);
  return (
    <>
      <PageHead title="New form template" lead="Add the questions, or start from a built-in template or a role's form. Save to publish it for every role.">
        <Link className="btn bs a-btn" href="/admin/jobs/templates">
          Back to templates
        </Link>
      </PageHead>
      <FormBuilder formId={null} name="" description="" template fields={[]} sources={copySourceOptions(sources)} labels={pick(strings, "apply.")} />
    </>
  );
}
