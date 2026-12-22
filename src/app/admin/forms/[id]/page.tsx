import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminCopySources, adminGetForm, copySourceOptions } from "@/modules/recruitment/applications-admin";
import { getStrings } from "@/modules/site/site-queries";
import { pick } from "@/modules/site/strings";
import { FormBuilder } from "../form-builder";
import "../../jobs/careers.css";

export const metadata: Metadata = { title: "Application form" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/forms/${id}`);
  const [d, sources, strings] = await Promise.all([adminGetForm(db, id), adminCopySources(db), getStrings()]);
  if (!d) notFound();
  if (d.form.template) redirect(`/admin/jobs/templates/${id}`);
  const used = d.jobs.length ? `Used by ${d.jobs.map((j) => j.title).join(", ")}` : "Not attached to a role yet";
  return (
    <>
      <PageHead title={d.form.name} lead={`${used} · updated ${fmtDate(d.form.updatedAt, true)}`}>
        <Link className="btn bs a-btn" href="/admin/forms">
          Back to forms
        </Link>
      </PageHead>
      <FormBuilder
        formId={d.form.id}
        name={d.form.name}
        description={d.form.description}
        status={d.form.status}
        labels={pick(strings, "apply.")}
        sources={copySourceOptions(sources, d.form.id)}
        fields={d.fields.map((f) => ({
          id: f.id,
          key: f.key,
          type: f.type,
          label: f.label,
          help: f.help,
          required: f.required,
          options: f.options,
          config: f.config,
        }))}
      />
    </>
  );
}
