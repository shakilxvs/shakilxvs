"use client";

import Link from "next/link";
import { RecordActions } from "@/components/admin/records";
import { useCallback, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { CheckboxField, LinesField, SelectField, SlugField, TextArea, TextField } from "@/components/admin/form/fields";
import { MarkdownField } from "@/components/admin/form/markdown-field";
import { PairsField } from "@/components/admin/form/pairs-field";
import { SeoFields } from "@/components/admin/form/seo-fields";
import { FormBuilder, type BuilderField, type CopySource } from "@/components/admin/form-builder/form-builder";
import type { ApplicationStage, SeoFields as SeoValue } from "@/lib/db/schema";
import type { ActionState } from "@/modules/admin/state";
import { saveJob } from "@/modules/recruitment/admin-actions";
import { detachRoleForm, saveFormTemplate, saveRoleForm } from "@/modules/recruitment/forms-actions";
import { ROLE_VIEW_LABELS, statusWords, type RoleView } from "@/modules/recruitment/role-status";
import { BOARD_STAGES, CLOSED_STAGES, STAGE_LABELS } from "@/modules/recruitment/stages";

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
  description: string;
  responsibilities: string[];
  requirements: string[];
  niceToHave: string[];
  offer: string[];
  process: { title: string; text: string }[];
  pay: string;
  postedOn: string;
  validThrough: string;
  sample: boolean;
  seo?: SeoValue | null;
};

type Option = { value: string; label: string };

export type RoleForm = {
  /** The role's own form, or null while it asks the default questions. */
  id: string | null;
  fields: BuilderField[];
  /** Other roles sharing this form (edits apply to them too). */
  sharedWith: string[];
  /** True when the role has no form yet and asks the default questions. */
  isDefault: boolean;
};

export type RoleApplicants = {
  total: number;
  stages: Partial<Record<ApplicationStage, number>>;
  recent: { id: string; ref: string; name: string; stage: ApplicationStage; createdAt: string }[];
};

export type Checklist = { ok: boolean; text: string }[];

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

const TABS = [
  { id: "details", label: "Details" },
  { id: "form", label: "Application form" },
  { id: "applicants", label: "Applicants" },
  { id: "publish", label: "Publish" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Fields on the Details tab, to bring it forward when the server flags one. */
const DETAIL_FIELDS = new Set(["title", "slug", "department", "location", "remote", "employmentType", "summary", "description", "responsibilities", "requirements", "niceToHave", "offer", "process", "pay", "postedOn", "validThrough"]);

/** Every status but Archived (the More card archives). Applicants and answers are kept in each. */
const STATUS_CHOICES = [
  { value: "draft", label: "Draft", text: "Not on the site. Keep working on it." },
  { value: "published", label: "Open", text: "Published: listed on /careers and taking applications." },
  { value: "paused", label: "Paused", text: "Off the list. Its page says hiring is paused for now." },
  { value: "under_review", label: "Under review", text: "Off the list. Its page says applications are closed while you review them." },
  { value: "filled", label: "Filled", text: "Off the list. Its page says the role has been filled." },
  { value: "closed", label: "Closed", text: "Off the list. Its page says applications are closed." },
];

/**
 * The role editor: one page with tabs for the role's details, its application form (a builder
 * with a live preview), its applicants, and publishing. Details and Publish are one form
 * (saved together); the application form saves on its own.
 */
export function RoleEditor({
  v,
  view,
  departments,
  initialTab,
  created,
  form,
  sources,
  applicants,
  checklist,
  labels,
}: {
  v: JobFormValues;
  view?: RoleView;
  departments: Option[];
  initialTab: Tab;
  created?: boolean;
  form: RoleForm;
  sources: CopySource[];
  applicants: RoleApplicants;
  checklist: Checklist;
  labels: Partial<Record<string, string>>;
}) {
  const isNew = !v.id;
  // Fresh inputs after a save changes the role's values. Saving the form only bumps the
  // role's updatedAt, so leaving it out keeps unsaved edits here.
  const detailsKey = JSON.stringify(v, (k, val) => (k === "updatedAt" ? undefined : val));
  // A save that changes a value remounts the form (above) in the same commit as its result, so
  // the result is kept here and the fresh form starts from it: "Saved." stays on screen.
  const [lastSave, setLastSave] = useState<ActionState>();
  const saveAndKeep = useCallback(async (prev: ActionState, fd: FormData) => {
    const result = await saveJob(prev, fd);
    setLastSave(result.status === "ok" ? { ...result, redirectTo: undefined } : undefined);
    return result;
  }, []);
  const [tab, setTab] = useState<Tab>(initialTab);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const id = useId();
  // A new role's questions are built before it exists and saved with its first save.
  const [startFields, setStartFields] = useState<BuilderField[]>(form.fields);
  const [formError, setFormError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const formDomId = `${id}-role`;

  const choose = (next: Tab, focus = false) => {
    setTab(next);
    if (focus) tabRefs.current[next]?.focus();
    const url = new URL(window.location.href);
    url.searchParams.delete("created");
    if (next === "details") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  };

  const onState = (s: ActionState) => {
    setFormError(s.status === "error" ? s.fieldErrors?.startFields : undefined);
    if (s.status !== "error") return;
    const keys = Object.keys(s.fieldErrors ?? {});
    if (keys.some((k) => DETAIL_FIELDS.has(k) || k.startsWith("seo"))) setTab("details");
    else if (keys.includes("startFields")) setTab("form");
  };

  const statusPill = view ? (
    <span className="a-pill" data-tone={view === "live" ? "ok" : view === "sample-hidden" || view === "expired" ? "warn" : undefined}>
      {view === "closed" ? statusWords(v.status ?? "closed") : ROLE_VIEW_LABELS[view]}
    </span>
  ) : (
    <span className="a-pill">New draft</span>
  );

  return (
    <div className="re">
      {created ? (
        <div className="a-banner re-created" data-tone="ok" role="status">
          <span>
            Role created {v.status === "published" ? "and open for applications" : "as a draft"}, with {form.fields.length} question
            {form.fields.length === 1 ? "" : "s"} on its application form.
          </span>
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => choose("form", true)}>
            Edit the form
          </button>
        </div>
      ) : null}

      <div className="re-tabs" role="tablist" aria-label="Role editor">
        {TABS.map((t, i) => {
          const count = t.id === "form" ? form.fields.length : t.id === "applicants" ? applicants.total : null;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${t.id}`}
              aria-controls={`${id}-panel-${t.id}`}
              aria-selected={tab === t.id}
              tabIndex={tab === t.id ? 0 : -1}
              className="re-tab"
              onClick={() => choose(t.id)}
              onKeyDown={(e) => {
                const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                if (e.key === "Home" || e.key === "End" || step) {
                  e.preventDefault();
                  const j = e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : (i + step + TABS.length) % TABS.length;
                  choose(TABS[j].id, true);
                }
              }}
            >
              {t.label}
              {t.id === "form" && isNew ? <span className="re-count">{startFields.length}</span> : count !== null && !isNew ? <span className="re-count">{count}</span> : null}
            </button>
          );
        })}
        <span className="re-status">{statusPill}</span>
      </div>

      <EditorForm key={detailsKey} id={formDomId} action={saveAndKeep} initialState={lastSave} aria-label={isNew ? "New role" : `Edit ${v.title}`} onState={onState} onPending={setSaving}>
        <input type="hidden" name="id" value={v.id} />
        {isNew ? <input type="hidden" name="startFields" value={JSON.stringify(startFields)} /> : null}
        <div role="tabpanel" id={`${id}-panel-details`} aria-labelledby={`${id}-tab-details`} hidden={tab !== "details"} className="a-stack">
          <DetailsPanel v={v} departments={departments} />
        </div>
        <div role="tabpanel" id={`${id}-panel-publish`} aria-labelledby={`${id}-tab-publish`} hidden={tab !== "publish"} className="a-stack">
          <PublishPanel v={v} view={view} checklist={checklist} />
        </div>
        <div className="re-bar" hidden={tab !== "details" && tab !== "publish"}>
          <span className="re-bar-t">
            {statusPill}
            {v.updatedAt ? <span className="a-hint">Saved {v.updatedAt}</span> : <span className="a-hint">Not saved yet</span>}
          </span>
          <SubmitButton intent="save" variant={v.status === "published" ? "bp" : "bs"}>
            {isNew ? "Save draft" : v.status === "published" ? "Save and update site" : "Save"}
          </SubmitButton>
          {v.status !== "published" ? <SubmitButton intent="publish">{isNew ? "Save and open" : "Open role"}</SubmitButton> : null}
        </div>
      </EditorForm>

      <div role="tabpanel" id={`${id}-panel-form`} aria-labelledby={`${id}-tab-form`} hidden={tab !== "form"}>
        {isNew ? (
          <div className="a-stack">
            {formError ? (
              <p className="a-banner" data-tone="error" role="alert" style={{ margin: 0 }}>
                {formError}
              </p>
            ) : null}
            <FormBuilder
              fields={form.fields}
              sources={sources}
              role={v.title || "this role"}
              labels={labels}
              onSaveTemplate={(name, fields) => saveFormTemplate({ name, fields })}
              staged={{
                onChange: setStartFields,
                note: "saved with the role",
                actions: (
                  <>
                    <SubmitButton intent="save" variant="bs" form={formDomId} busy={saving}>
                      Save draft
                    </SubmitButton>
                    <SubmitButton intent="publish" form={formDomId} busy={saving}>
                      Save and open
                    </SubmitButton>
                  </>
                ),
              }}
            />
          </div>
        ) : (
          <RoleFormPanel jobId={v.id} title={v.title} form={form} sources={sources} labels={labels} />
        )}
      </div>

      <div role="tabpanel" id={`${id}-panel-applicants`} aria-labelledby={`${id}-tab-applicants`} hidden={tab !== "applicants"}>
        <ApplicantsPanel jobId={v.id} applicants={applicants} isNew={isNew} />
      </div>
    </div>
  );
}

function DetailsPanel({ v, departments }: { v: JobFormValues; departments: Option[] }) {
  return (
    <>
      <section className="a-card" aria-labelledby="re-basics">
        <div className="a-card-h">
          <h2 id="re-basics">Basics</h2>
        </div>
        <div className="a-fields">
          <TextField name="title" label="Job title" required defaultValue={v.title} maxLength={120} />
          <SlugField from="title" prefix="/careers/" defaultValue={v.slug} />
          <div className="a-row2">
            <SelectField name="department" label="Team" defaultValue={v.department} options={departments} />
            <TextField name="location" label="Location" hint="e.g. Remote, or Dhaka, Bangladesh. Empty means Remote." defaultValue={v.location} maxLength={80} />
          </div>
          <div className="a-row2">
            <SelectField name="remote" label="Work arrangement" defaultValue={v.remote} options={REMOTE} />
            <SelectField name="employmentType" label="Job type" defaultValue={v.employmentType} options={EMPLOYMENT} />
          </div>
        </div>
      </section>

      <section className="a-card" aria-labelledby="re-desc">
        <div className="a-card-h">
          <h2 id="re-desc">Description</h2>
        </div>
        <div className="a-fields">
          <TextArea name="summary" label="Intro" hint="Two or three sentences at the top of the role page. Also used by search engines." defaultValue={v.summary} rows={3} maxLength={400} />
          <MarkdownField
            name="description"
            label="Full description"
            defaultValue={v.description}
            maxLength={20000}
            hint="Optional. Shown under the intro."
          />
        </div>
      </section>

      <section className="a-card" aria-labelledby="re-role">
        <div className="a-card-h">
          <h2 id="re-role">The role</h2>
        </div>
        <div className="a-fields">
          <LinesField name="responsibilities" label="Responsibilities" hint="One per line. Shown as “The work”." defaultValue={v.responsibilities} />
          <LinesField name="offer" label="What we provide" hint="One per line: tools, equipment and support. Empty hides the section." defaultValue={v.offer} />
          <LinesField name="requirements" label="Requirements" hint="One per line. Shown as “You bring”." defaultValue={v.requirements} />
          <LinesField name="niceToHave" label="Nice to have" hint="Optional. One per line." defaultValue={v.niceToHave} />
        </div>
      </section>

      <section className="a-card" aria-labelledby="re-pay">
        <div className="a-card-h">
          <h2 id="re-pay">Pay and dates</h2>
        </div>
        <div className="a-fields">
          <TextField name="pay" label="Pay" hint="A confirmed band, or “Negotiable”. Leave empty to hide it." defaultValue={v.pay} maxLength={80} />
          <div className="a-row2">
            <TextField name="postedOn" label="Posted on" type="date" hint="Set to today when you open it, if empty." defaultValue={v.postedOn} />
            <TextField name="validThrough" label="Application deadline" type="date" hint="Optional. Shown on the role page. Applications close when this day ends (Dhaka time)." defaultValue={v.validThrough} />
          </div>
        </div>
      </section>

      <section className="a-card" aria-labelledby="re-steps">
        <div className="a-card-h">
          <h2 id="re-steps">How you hire</h2>
        </div>
        <div className="a-fields">
          <PairsField name="process" label="Hiring steps" hint="Shown on the role page, in order." defaultValue={v.process} titleLabel="Step" textLabel="What happens" max={10} multiline />
        </div>
      </section>

      <SeoFields v={v.seo} />
    </>
  );
}

function PublishPanel({ v, view, checklist }: { v: JobFormValues; view?: RoleView; checklist: Checklist }) {
  const current = v.status ?? "draft";
  const special = !STATUS_CHOICES.some((c) => c.value === current) && current !== "archived";
  // An archived role has nothing picked: saving keeps it archived until a status is chosen.
  const [picked, setPicked] = useState(current);
  return (
    <>
      <section className="a-card" aria-labelledby="re-status">
        <div className="a-card-h">
          <h2 id="re-status">Status</h2>
          {current === "archived" ? <span className="a-pill">Archived</span> : null}
        </div>
        <div className="a-fields">
          <div className="re-choices" role="radiogroup" aria-labelledby="re-status">
            {[...STATUS_CHOICES, ...(special ? [{ value: current, label: statusWords(current), text: "Off the site, as set before." }] : [])].map((c) => (
              <label key={c.value} className="re-choice">
                <input type="radio" name="status" value={c.value} checked={picked === c.value} onChange={() => setPicked(c.value)} />
                <span>
                  <strong>{c.label}</strong>
                  <span className="a-hint">{c.text}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="a-hint" style={{ margin: 0 }}>
            Saving keeps the status picked here. {current === "archived" ? "This role is archived: pick a status and save to bring it back." : ""}
          </p>
        </div>
      </section>

      <section className="a-card" aria-labelledby="re-vis">
        <div className="a-card-h">
          <h2 id="re-vis">On the live site</h2>
          {view === "sample-hidden" ? (
            <span className="a-pill" data-tone="warn">
              Sample, hidden on live site
            </span>
          ) : view === "live" ? (
            <span className="a-pill" data-tone="ok">
              Live
            </span>
          ) : view === "expired" ? (
            <span className="a-pill" data-tone="warn">
              Deadline passed
            </span>
          ) : (
            <span className="a-pill">Not listed</span>
          )}
        </div>
        <div className="a-fields">
          {view === "sample-hidden" ? (
            <p className="re-note" data-tone="warn">
              This is a sample role that came with the site. Sample content is off (Settings → Show sample content), so the live site hides it. Untick “Sample listing” and save to show it for real.
            </p>
          ) : view === "expired" ? (
            <p className="re-note" data-tone="warn">
              The deadline has passed, so the role is off /careers and its page says applications closed. Move or clear the deadline on the Details tab to take applications again.
            </p>
          ) : view === "closed" ? (
            <p className="re-note">
              Off /careers. Anyone with the link to /careers/{v.slug} sees a short notice instead of the Apply button.
            </p>
          ) : null}
          <CheckboxField name="sample" label="Sample listing" hint="An example role. Shown only while Settings → Show sample content is on, and never indexed." defaultChecked={v.sample} />
        </div>
      </section>

      <section className="a-card" aria-labelledby="re-check">
        <div className="a-card-h">
          <h2 id="re-check">Before you open it</h2>
        </div>
        <ul className="re-check">
          {checklist.map((c) => (
            <li key={c.text} data-ok={c.ok || undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={c.ok ? "M5 12l4 4 10-10" : "M12 8v5M12 16.5v.5"} />
              </svg>
              <span>
                <span className="sr-only">{c.ok ? "Done: " : "To do: "}</span>
                {c.text}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {v.id ? (
        <section className="a-card" aria-labelledby="re-more">
          <div className="a-card-h">
            <h2 id="re-more">More</h2>
          </div>
          <div className="a-fields">
            <RecordActions kind="job" id={v.id} status={v.status} noun="role">
              {view === "live" || view === "expired" || view === "closed" ? (
                <Link href={`/careers/${v.slug}`} target="_blank" prefetch={false} className="btn bs a-btn a-btn-sm">
                  View the role page
                  <span className="sr-only"> (opens in a new tab)</span>
                </Link>
              ) : null}
              {view === "live" ? (
                <Link href={`/careers/${v.slug}/apply`} target="_blank" prefetch={false} className="btn bs a-btn a-btn-sm">
                  View the apply page
                  <span className="sr-only"> (opens in a new tab)</span>
                </Link>
              ) : null}
              {v.status === "published" ? (
                <SubmitButton intent="close" variant="bs" size="sm" confirm="Close this role? It comes off the site; applicants and their answers are kept.">
                  Close role
                </SubmitButton>
              ) : null}
              {v.status !== "archived" ? (
                <SubmitButton intent="archive" variant="bs" size="sm" confirm="Archive this role? It is hidden everywhere but kept in history.">
                  Archive
                </SubmitButton>
              ) : (
                <SubmitButton intent="restore" variant="bs" size="sm">
                  Restore to drafts
                </SubmitButton>
              )}
            </RecordActions>
          </div>
        </section>
      ) : null}
    </>
  );
}

function RoleFormPanel({ jobId, title, form, sources, labels }: { jobId: string; title: string; form: RoleForm; sources: CopySource[]; labels: Partial<Record<string, string>> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>({ status: "idle" });
  // The first save (or a copy) gives the role a new form, and the builder remounts for it.
  // Keep the save result so the new builder still says it was saved.
  const [saved, setSaved] = useState<ActionState>();
  return (
    <div className="a-stack">
      {form.sharedWith.length ? (
        <div className="re-note" data-tone="warn" role="note">
          <span>
            This form is shared with {form.sharedWith.map((t) => `“${t}”`).join(", ")}. Changes here change it there too.
          </span>
          <button
            type="button"
            className="btn bs a-btn a-btn-sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await detachRoleForm(jobId);
                setMsg(res);
                setSaved(undefined);
                if (res.status === "ok") router.refresh();
              })
            }
          >
            Give this role its own copy
          </button>
        </div>
      ) : null}
      {form.isDefault ? (
        <p className="re-note" role="note">
          This role asks the default questions. Save here to give it its own form.
        </p>
      ) : null}
      {msg.status !== "idle" ? (
        <p className="a-banner" data-tone={msg.status === "ok" ? "ok" : "error"} role="status" style={{ margin: 0 }}>
          {msg.message}
        </p>
      ) : null}
      <FormBuilder
        key={form.id ?? "default"}
        fields={form.fields}
        sources={sources}
        role={title}
        labels={labels}
        notice={saved}
        onSaved={setSaved}
        onSave={(fields) => saveRoleForm(jobId, { fields })}
        onSaveTemplate={(name, fields) => saveFormTemplate({ name, fields })}
      />
    </div>
  );
}

function ApplicantsPanel({ jobId, applicants, isNew }: { jobId: string; applicants: RoleApplicants; isNew: boolean }) {
  if (isNew) {
    return (
      <div className="a-card a-empty">
        <p style={{ margin: 0 }}>Applicants show up here once the role is open.</p>
      </div>
    );
  }
  const max = Math.max(1, ...BOARD_STAGES.map((s) => applicants.stages[s] ?? 0));
  const closed = CLOSED_STAGES.reduce((n, s) => n + (applicants.stages[s] ?? 0), 0);
  return (
    <div className="a-stack">
      <section className="a-card" aria-labelledby="re-pipe">
        <div className="a-card-h re-apps-h">
          <h2 id="re-pipe">
            {applicants.total} {applicants.total === 1 ? "applicant" : "applicants"}
          </h2>
          <div className="re-more">
            <a className="btn bs a-btn a-btn-sm" href={`/api/admin/applications.csv?job=${jobId}`} download>
              Export CSV
            </a>
            <Link className="btn bp a-btn a-btn-sm" href={`/admin/applications?job=${jobId}`}>
              Open all applicants
            </Link>
          </div>
        </div>
        <ol className="re-pipe">
          {BOARD_STAGES.map((s) => {
            const n = applicants.stages[s] ?? 0;
            return (
              <li key={s}>
                <Link href={`/admin/applications?job=${jobId}&stage=${s}`}>
                  <span className="re-pipe-n">{n}</span>
                  <span className="re-pipe-l">{STAGE_LABELS[s]}</span>
                  <span className="re-pipe-bar" aria-hidden="true">
                    <span style={{ transform: `scaleX(${n / max})` }} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
        {closed ? (
          <p className="a-hint" style={{ margin: 0, padding: "0 24px 20px" }}>
            Plus {closed} rejected or withdrawn.
          </p>
        ) : null}
      </section>
      <section className="a-card" aria-labelledby="re-recent">
        <div className="a-card-h">
          <h2 id="re-recent">Latest</h2>
        </div>
        {applicants.recent.length ? (
          <ul className="re-recent">
            {applicants.recent.map((a) => (
              <li key={a.id}>
                <Link href={`/admin/applications/${a.id}`}>{a.name}</Link>
                <span className="a-hint">{a.ref}</span>
                <span className="a-pill" data-tone={a.stage === "applied" ? "warn" : undefined}>
                  {STAGE_LABELS[a.stage]}
                </span>
                <span className="a-hint">{a.createdAt}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="a-empty" style={{ margin: 0 }}>
            No applications yet.
          </p>
        )}
      </section>
    </div>
  );
}
