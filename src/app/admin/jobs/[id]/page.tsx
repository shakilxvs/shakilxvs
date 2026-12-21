import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { JOB_STATUSES } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetJob } from "@/modules/recruitment/admin";
import { DEPARTMENTS } from "@/modules/recruitment/content";
import { JobForm } from "../job-form";

export const metadata: Metadata = { title: "Edit role" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/jobs/${id}`);
  const r = await adminGetJob(db, id);
  if (!r) notFound();
  const departments = DEPARTMENTS.map((d) => ({ value: d.slug, label: d.name }));
  // Keep a department that is no longer in the list selectable, so a save does not silently change it.
  if (!departments.some((d) => d.value === r.department)) departments.push({ value: r.department, label: r.department });
  return (
    <>
      <PageHead title={r.title} lead={`/careers/${r.slug}`} />
      <JobForm
        key={r.updatedAt.toISOString()}
        departments={departments}
        statuses={JOB_STATUSES}
        v={{
          id: r.id,
          status: r.status,
          updatedAt: fmtDate(r.updatedAt, true),
          title: r.title,
          slug: r.slug,
          department: r.department,
          location: r.location,
          remote: r.remote,
          employmentType: r.employmentType,
          summary: r.summary,
          responsibilities: r.responsibilities,
          requirements: r.requirements,
          niceToHave: r.niceToHave,
          process: r.process,
          pay: r.pay ?? "",
          postedOn: r.postedOn ?? "",
          validThrough: r.validThrough ?? "",
          sample: r.sample,
        }}
      />
    </>
  );
}
