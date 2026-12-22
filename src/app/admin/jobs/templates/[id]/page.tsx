import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { DangerZone } from "@/components/admin/records";
import { deleteForm } from "@/modules/recruitment/form-delete-actions";
import { adminCopySources, adminGetForm, copySourceOptions } from "@/modules/recruitment/applications-admin";
import { getStrings } from "@/modules/site/site-queries";
import { pick } from "@/modules/site/strings";
import { FormBuilder } from "../../../forms/form-builder";
import "../../careers.css";

export const metadata: Metadata = { title: "Form template" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/jobs/templates/${id}`);
  const [d, sources, strings] = await Promise.all([adminGetForm(db, id), adminCopySources(db), getStrings()]);
  if (!d) notFound();
  if (!d.form.template) redirect(`/admin/forms/${id}`);
  return (
    <>
      <PageHead title={d.form.name} lead={`Form template · updated ${fmtDate(d.form.updatedAt, true)}`}>
        <Link className="btn bs a-btn" href="/admin/jobs/templates">
          Back to templates
        </Link>
        {d.form.status === "active" && d.fields.length ? (
          <Link className="btn bp a-btn" href={`/admin/jobs/new?template=${d.form.id}`}>
            New role from this template
          </Link>
        ) : null}
      </PageHead>
      <FormBuilder
        formId={d.form.id}
        name={d.form.name}
        description={d.form.description}
        status={d.form.status}
        template
        labels={pick(strings, "apply.")}
        sources={copySourceOptions(sources, d.form.id)}
        fields={d.fields.map((f) => ({ id: f.id, key: f.key, type: f.type, label: f.label, help: f.help, required: f.required, options: f.options, config: f.config }))}
      />
      <DangerZone
        action={deleteForm.bind(null, d.form.id)}
        confirm={`Delete “${d.form.name}” for good? Applicants keep their answers. This can't be undone.`}
        blocked={
          d.form.status === "active"
            ? "Unpublish this template to delete it."
            : d.jobs.length
              ? `Used by ${d.jobs.map((j) => j.title).join(", ")}. Give those roles another form first.`
              : null
        }
      />
    </>
  );
}
