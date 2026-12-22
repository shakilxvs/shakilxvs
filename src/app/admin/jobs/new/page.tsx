import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetJob, adminListRoles } from "@/modules/recruitment/admin";
import { adminCopySources, copySourceOptions } from "@/modules/recruitment/applications-admin";
import { DEPARTMENTS, HIRING_STEPS } from "@/modules/recruitment/content";
import { FORM_TEMPLATES } from "@/modules/recruitment/form-templates";
import { statusWords } from "@/modules/recruitment/role-status";
import { getStrings } from "@/modules/site/site-queries";
import { pick } from "@/modules/site/strings";
import { RoleEditor } from "../role-editor";
import { StartPicker } from "./start-picker";
import "../careers.css";

export const metadata: Metadata = { title: "New role" };

const BUILTIN = "builtin-";
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/jobs/new");
  const sp = await searchParams;
  const copyId = one(sp.copy);
  const templateId = one(sp.template);
  const [roles, sources, strings, copy] = await Promise.all([adminListRoles(db), adminCopySources(db), getStrings(), copyId ? adminGetJob(db, copyId) : null]);

  const saved = sources.filter((s) => s.template && s.fields.length);
  const builtin = templateId?.startsWith(BUILTIN) ? FORM_TEMPLATES.find((t) => `${BUILTIN}${t.id}` === templateId) : undefined;
  const fromTemplate = builtin ? { name: builtin.name, fields: builtin.fields } : saved.find((s) => s.id === templateId);
  const copyForm = copy?.formId ? sources.find((s) => s.id === copy.formId) : undefined;
  const fields = (copy ? (copyForm?.fields ?? FORM_TEMPLATES[0].fields) : (fromTemplate?.fields ?? FORM_TEMPLATES[0].fields)).map((f) => ({ ...f }));

  const base = {
    id: "",
    title: "",
    slug: "",
    department: DEPARTMENTS[0].slug,
    location: "Remote",
    remote: "remote" as const,
    employmentType: "FULL_TIME" as const,
    summary: "",
    description: "",
    responsibilities: [] as string[],
    requirements: [] as string[],
    niceToHave: [] as string[],
    offer: [] as string[],
    process: HIRING_STEPS.map((s) => ({ ...s })),
    pay: "",
    postedOn: "",
    validThrough: "",
    sample: false,
  };
  const v = copy
    ? {
        ...base,
        title: `${copy.title} (copy)`.slice(0, 120),
        department: copy.department,
        location: copy.location,
        remote: copy.remote,
        employmentType: copy.employmentType,
        summary: copy.summary,
        description: copy.description,
        responsibilities: copy.responsibilities,
        requirements: copy.requirements,
        niceToHave: copy.niceToHave,
        offer: copy.offer,
        process: copy.process,
        pay: copy.pay ?? "",
      }
    : base;

  const departments = DEPARTMENTS.map((d) => ({ value: d.slug, label: d.name }));
  if (!departments.some((d) => d.value === v.department)) departments.push({ value: v.department, label: v.department });

  return (
    <>
      <PageHead title="New role" lead="Fill in the details and build the application form, then save it as a draft or open it for applications." />
      <StartPicker
        roles={roles.map((r) => ({ id: r.id, label: `${r.title} (${statusWords(r.status)}${r.sample ? ", sample" : ""})` }))}
        templates={[
          ...FORM_TEMPLATES.map((t) => ({ id: `${BUILTIN}${t.id}`, label: `${t.name} (built-in)` })),
          ...saved.map((s) => ({ id: s.id, label: s.name })),
        ]}
        copied={copy?.title}
        template={copy ? undefined : fromTemplate?.name}
      />
      <RoleEditor
        key={`${copyId ?? ""}:${templateId ?? ""}`}
        initialTab="details"
        departments={departments}
        form={{ id: null, fields, isDefault: false, sharedWith: [] }}
        sources={copySourceOptions(sources)}
        applicants={{ total: 0, stages: {}, recent: [] }}
        checklist={[]}
        labels={pick(strings, "apply.")}
        v={v}
      />
    </>
  );
}
