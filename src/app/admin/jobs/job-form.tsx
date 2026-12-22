"use client";

import { SeoFields } from "@/components/admin/form/seo-fields";
import type { SeoFields as SeoValue } from "@/lib/db/schema";
import Link from "next/link";
import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { CheckboxField, LinesField, SelectField, SlugField, TextArea, TextField } from "@/components/admin/form/fields";
import { PairsField } from "@/components/admin/form/pairs-field";
import { StatusPill, statusLabel } from "@/components/admin/ui";
import { saveJob } from "@/modules/recruitment/admin-actions";

export type JobFormValues = {
  id: string;
  /** Saved status (undefined for a new role). */
  status?: string;
  updatedAt?: string;
  title: string;
  slug: string;
  department: string;
  location: string;
  remote: string;
  employmentType: string;
  summary: string;
  responsibilities: string[];
  requirements: string[];
  niceToHave: string[];
  offer: string[];
  process: { title: string; text: string }[];
  pay: string;
  postedOn: string;
  validThrough: string;
  sample: boolean;
  /** Application form id ("" = default questions). */
  formId: string;
  seo?: SeoValue | null;
};

type Option = { value: string; label: string };

const REMOTE: Option[] = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];

const EMPLOYMENT: Option[] = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACTOR", label: "Contract" },
  { value: "TEMPORARY", label: "Temporary" },
  { value: "INTERN", label: "Internship" },
];

const STATUS_HELP: Record<string, string> = {
  draft: "Not on the site.",
  published: "Open: listed on /careers and taking applications.",
  paused: "Hidden while hiring is on hold.",
  under_review: "Hidden while applications are reviewed.",
  closed: "Hidden. No longer taking applications.",
  filled: "Hidden. The role has been filled.",
  archived: "Hidden everywhere, kept in history.",
};

export function JobForm({
  v,
  departments,
  statuses,
  forms,
}: {
  v: JobFormValues;
  departments: Option[];
  statuses: readonly string[];
  forms: Option[];
}) {
  return (
    <EditorForm action={saveJob} aria-label={v.id ? `Edit ${v.title}` : "New role"}>
      <input type="hidden" name="id" value={v.id} />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-label="Basics">
            <div className="a-fields">
              <TextField name="title" label="Title" required defaultValue={v.title} maxLength={120} />
              <SlugField from="title" prefix="/careers/" defaultValue={v.slug} />
              <div className="a-row2">
                <SelectField name="department" label="Department" defaultValue={v.department} options={departments} />
                <TextField name="location" label="Location" hint="e.g. Remote, or Dhaka, Bangladesh. Empty means Remote." defaultValue={v.location} maxLength={80} />
              </div>
              <div className="a-row2">
                <SelectField name="remote" label="Work arrangement" defaultValue={v.remote} options={REMOTE} />
                <SelectField name="employmentType" label="Employment type" defaultValue={v.employmentType} options={EMPLOYMENT} />
              </div>
              <TextArea name="summary" label="Summary" hint="Two or three sentences. Also the meta description." defaultValue={v.summary} rows={3} maxLength={400} />
            </div>
          </section>
          <section className="a-card" aria-label="The role">
            <div className="a-fields">
              <LinesField name="responsibilities" label="What you will do" defaultValue={v.responsibilities} />
              <LinesField name="offer" label="What we provide" hint="One per line: the tools, equipment and support we give. Empty hides the section." defaultValue={v.offer} />
              <LinesField name="requirements" label="What we look for" defaultValue={v.requirements} />
              <LinesField name="niceToHave" label="Nice to have" defaultValue={v.niceToHave} />
              <PairsField name="process" label="Hiring steps" hint="Shown on the role page. New roles start with the standard process." defaultValue={v.process} titleLabel="Step" textLabel="What happens" max={10} />
            </div>
          </section>
          <section className="a-card" aria-label="Application form">
            <div className="a-fields">
              <SelectField
                name="formId"
                label="Application form"
                hint="The questions on /careers/…/apply. The default asks for a CV, a link and a short note. Build forms under Forms."
                defaultValue={v.formId}
                options={[{ value: "", label: "Default questions" }, ...forms]}
              />
            </div>
          </section>
          <section className="a-card" aria-label="Pay and dates">
            <div className="a-fields">
              <TextField name="pay" label="Pay" hint="Only a verified band. Leave empty until it is confirmed." defaultValue={v.pay} maxLength={80} />
              <div className="a-row2">
                <TextField name="postedOn" label="Posted on" type="date" hint="Set to today on publish if empty." defaultValue={v.postedOn} />
                <TextField name="validThrough" label="Open until" type="date" hint="Optional closing date." defaultValue={v.validThrough} />
              </div>
              <CheckboxField name="sample" label="Sample listing" hint="Shown only while placeholders are on, and never indexed." defaultChecked={v.sample} />
            </div>
          </section>
          <SeoFields v={v.seo} />
        </div>
        <JobPanel v={v} statuses={statuses} />
      </div>
    </EditorForm>
  );
}

/** Right-hand panel: the hiring status select, then Save, Publish and Archive. */
function JobPanel({ v, statuses }: { v: JobFormValues; statuses: readonly string[] }) {
  const isNew = !v.status;
  const options = statuses.map((s) => ({ value: s, label: statusLabel(s) }));
  return (
    <aside className="a-card a-side-panel" aria-label="Publishing">
      <div className="a-card-h">
        <h2>Status</h2>
        <StatusPill status={v.status ?? "draft"} label={isNew ? "New draft" : undefined} />
      </div>
      <div className="a-fields" style={{ gap: 12 }}>
        <SelectField name="status" label="Hiring status" hint={STATUS_HELP[v.status ?? "draft"]} defaultValue={v.status ?? "draft"} options={options} />
        <SubmitButton intent="save" variant={v.status === "published" ? "bp" : "bs"}>
          {v.status === "published" ? "Save and update site" : "Save"}
        </SubmitButton>
        {v.status !== "published" ? <SubmitButton intent="publish">Publish</SubmitButton> : null}
        {v.status && v.status !== "archived" ? (
          <SubmitButton intent="archive" variant="bs" confirm="Archive this role? It is hidden everywhere but kept in history.">
            Archive
          </SubmitButton>
        ) : null}
        {v.status === "published" && v.slug ? (
          <Link href={`/careers/${v.slug}`} target="_blank" className="a-hint" style={{ textDecoration: "underline" }}>
            View on the site
          </Link>
        ) : null}
        {v.updatedAt ? <p className="a-hint" style={{ margin: 0 }}>Last saved {v.updatedAt}</p> : null}
      </div>
    </aside>
  );
}
