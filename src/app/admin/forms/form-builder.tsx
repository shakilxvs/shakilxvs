"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FormBuilder as Builder, type BuilderField, type CopySource } from "@/components/admin/form-builder/form-builder";
import type { ActionState } from "@/modules/admin/state";
import { saveForm, setFormStatus } from "@/modules/recruitment/forms-actions";

export type { BuilderField };

/**
 * A form in the library (Forms): its name and notes, then the same builder roles use.
 * Most owners edit forms from a role's Application form tab instead.
 */
export function FormBuilder({
  formId,
  name: initialName,
  description: initialDescription,
  fields,
  status,
  sources = [],
  labels,
}: {
  formId: string | null;
  name: string;
  description: string;
  fields: BuilderField[];
  status?: "active" | "archived";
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

  return (
    <div className="a-stack">
      <section className="a-card" aria-labelledby={`${id}-h`}>
        <div className="a-card-h">
          <h2 id={`${id}-h`}>Form</h2>
          {status ? (
            <span className="a-pill" data-tone={status === "active" ? "ok" : undefined}>
              {status === "active" ? "Active" : "Archived"}
            </span>
          ) : null}
        </div>
        <div className="a-fields">
          <div className="a-row2">
            <div className="field">
              <label htmlFor={`${id}-name`}>Name</label>
              <input id={`${id}-name`} className="input" value={name} maxLength={120} placeholder="e.g. Design roles" onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-desc`}>Notes</label>
              <input id={`${id}-desc`} className="input" value={description} maxLength={400} placeholder="For you only" onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>
          {formId && status ? (
            <div>
              <button
                type="button"
                className="btn bs a-btn a-btn-sm"
                disabled={pending}
                onClick={() => {
                  if (status === "active" && !window.confirm("Archive this form? Roles using it go back to the default questions.")) return;
                  start(async () => {
                    const res = await setFormStatus(formId, status === "active" ? "archived" : "active");
                    setMsg(res);
                    router.refresh();
                  });
                }}
              >
                {status === "active" ? "Archive form" : "Restore form"}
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
          const res = await saveForm(formId, { name, description, fields: f });
          if (res.status === "ok" && res.redirectTo) router.replace(res.redirectTo);
          return res;
        }}
        onSaved={() => setBase({ name, description })}
      />
    </div>
  );
}
