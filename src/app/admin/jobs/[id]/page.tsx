import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetJob, adminRoleApplicants } from "@/modules/recruitment/admin";
import { adminCopySources } from "@/modules/recruitment/applications-admin";
import { DEPARTMENTS } from "@/modules/recruitment/content";
import { DEFAULT_FIELDS } from "@/modules/recruitment/form-schema";
import { roleView } from "@/modules/recruitment/role-status";
import { getShowPlaceholders } from "@/modules/settings/queries";
import { getStrings } from "@/modules/site/site-queries";
import { pick } from "@/modules/site/strings";
import { RoleEditor, type Checklist } from "../role-editor";
import "../careers.css";

export const metadata: Metadata = { title: "Edit role" };

const TABS = ["details", "form", "applicants", "publish"] as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { db } = await requireAdmin(`/admin/jobs/${id}`);
  const r = await adminGetJob(db, id);
  if (!r) notFound();
  const [sources, applicants, showSamples, strings] = await Promise.all([adminCopySources(db), adminRoleApplicants(db, r.id), getShowPlaceholders(), getStrings()]);

  const own = r.formId ? sources.find((s) => s.id === r.formId) : undefined;
  const fields = own ? own.fields : DEFAULT_FIELDS;
  const view = roleView(r, showSamples);
  const departments = DEPARTMENTS.map((d) => ({ value: d.slug, label: d.name }));
  // Keep a department that is no longer in the list selectable, so a save does not silently change it.
  if (!departments.some((d) => d.value === r.department)) departments.push({ value: r.department, label: r.department });
  const today = new Date().toISOString().slice(0, 10);
  const checklist: Checklist = [
    { ok: Boolean(r.summary.trim()), text: "An intro of two or three sentences" },
    { ok: r.responsibilities.length > 0, text: "At least one responsibility" },
    { ok: r.requirements.length > 0, text: "At least one requirement" },
    { ok: fields.some((f) => f.type !== "section"), text: "An application form with questions" },
    { ok: !r.validThrough || r.validThrough >= today, text: r.validThrough ? `Deadline ${fmtDate(r.validThrough)} is still ahead` : "No deadline, or one still ahead" },
    { ok: !r.sample, text: "Not marked as a sample (samples stay hidden on the live site)" },
  ];
  const total = Object.values(applicants.stages).reduce((a, b) => a + (b ?? 0), 0);
  const tab = TABS.includes(sp.tab as (typeof TABS)[number]) ? (sp.tab as (typeof TABS)[number]) : "details";

  return (
    <>
      <PageHead title={r.title} lead={`/careers/${r.slug}`} />
      <RoleEditor
        key={r.updatedAt.toISOString()}
        initialTab={tab}
        created={sp.created === "1"}
        view={view}
        departments={departments}
        form={{
          fields: own ? own.fields : DEFAULT_FIELDS.map((f) => ({ ...f })),
          isDefault: !own,
          sharedWith: own ? own.roles.filter((t) => t !== r.title) : [],
        }}
        sources={sources
          .filter((s) => s.id !== r.formId)
          .map((s) => ({ id: s.id, label: s.roles.length ? s.roles.join(", ") : s.name, fields: s.fields }))}
        applicants={{
          total,
          stages: applicants.stages,
          recent: applicants.recent.map((a) => ({ ...a, createdAt: fmtDate(a.createdAt) })),
        }}
        checklist={checklist}
        labels={pick(strings, "apply.")}
        v={{
          id: r.id,
          seo: r.seo,
          status: r.status,
          updatedAt: fmtDate(r.updatedAt, true),
          title: r.title,
          slug: r.slug,
          department: r.department,
          location: r.location,
          remote: r.remote,
          employmentType: r.employmentType,
          summary: r.summary,
          description: r.description,
          responsibilities: r.responsibilities,
          requirements: r.requirements,
          niceToHave: r.niceToHave,
          offer: r.offer,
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
