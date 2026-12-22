"use client";

import { confirmDialog } from "@/components/admin/controls/confirm";
import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FormBuilder as Builder, type BuilderField, type CopySource } from "@/components/admin/form-builder/form-builder";
import type { ActionState } from "@/modules/admin/state";
import { duplicateForm, saveForm, saveFormTemplate, setFormStatus } from "@/modules/recruitment/forms-actions";

export type { BuilderField };

/**
 * A form in the library (Forms) or a reusable template (Careers → Form templates): its name and
 * notes, then the same builder roles use. Most owners edit a role's form from its Application
 * form tab instead.
 */
export function FormBuilder({
  formId,
  name: initialName,
  description: initialDescription,
  fields,
  status,
  template = false,
  sources = [],
  labels,
}: {
  formId: string | null;
  name: string;
  description: string;
  fields: BuilderField[];
  status?: "active" | "archived";
  /** A reusable template: published templates are offered under Start from on every role. */
  template?: boolean;
  sources?: CopySource[];
  labels?: Partial<Record<string, string>>;
}) {
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [base, setBase] = useState({ name: initialName, description: initialDescription });
  const [msg, setMsg] = useState<ActionState>({ status: "idle" });
  const [pending, start] = useTransition();
  const live = status === "active";
  const statusWord = template ? (live ? "Published" : "Unpublished") : live ? "Active" : "Archived";

  const toggle = async () => {
    if (!formId || !status) return;
    if (live && !template && !(await confirmDialog("Archive this form? Roles using it go back to the default questions."))) return;
    start(async () => {
      setMsg(await setFormStatus(formId, live ? "archived" : "active"));
      router.refresh();
    });
  };

  const copy = () => {
    if (!formId) return;
    start(async () => {
      const res = await duplicateForm(formId);
      setMsg(res);
      if (res.status === "ok" && res.redirectTo) router.push(res.redirectTo);
    });
  };

  return (
    <div className="a-stack">
      <section className="a-card" aria-labelledby={`${id}-h`}>
        <div className="a-card-h">
          <h2 id={`${id}-h`}>{template ? "Template" : "Form"}</h2>
          {status ? (
            <span className="a-pill" data-tone={live ? "ok" : undefined}>
              {statusWord}
            </span>
          ) : null}
        </div>
        <div className="a-fields">
          <div className="a-row2">
            <div className="field">
              <label htmlFor={`${id}-name`}>Name</label>
              <input
                id={`${id}-name`}
                className="input"
                value={name}
                maxLength={120}
                placeholder={template ? "e.g. Marketing roles" : "e.g. Design roles"}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor={`${id}-desc`}>Notes</label>
              <input id={`${id}-desc`} className="input" value={description} maxLength={400} placeholder="For you only" onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>
          {template ? (
            <p className="a-hint" style={{ margin: 0 }}>
              {live
                ? "Published: every role can pick it under Start from. A role gets its own copy, so changing this template never changes a role."
                : "Unpublished: roles do not see it under Start from. Publish it when it is ready."}
            </p>
          ) : null}
          {formId && status ? (
            <div className="fb-row-acts">
              <button type="button" className={`btn ${template && !live ? "bp" : "bs"} a-btn a-btn-sm`} disabled={pending} onClick={toggle}>
                {template ? (live ? "Unpublish" : "Publish") : live ? "Archive form" : "Restore form"}
              </button>
              <button type="button" className="btn bs a-btn a-btn-sm" disabled={pending} onClick={copy}>
                Duplicate
              </button>
            </div>
          ) : null}
          {msg.status !== "idle" ? (
            <p className="a-banner" data-tone={msg.status === "ok" ? "ok" : "error"} role="status" style={{ margin: 0 }}>
              {msg.message}
            </p>
          ) : null}
        </div>
      </section>
      <Builder
        fields={fields}
        sources={sources}
        role={name || "this role"}
        labels={labels}
        extraDirty={name !== base.name || description !== base.description}
        onSave={async (f) => {
          const res = await saveForm(formId, { name, description, fields: f }, { template });
          if (res.status === "ok" && res.redirectTo) router.replace(res.redirectTo);
          return res;
        }}
        onSaved={() => setBase({ name, description })}
        onSaveTemplate={template ? undefined : (n, f) => saveFormTemplate({ name: n, fields: f })}
      />
    </div>
  );
}
