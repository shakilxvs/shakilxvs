"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import type { FieldConfig, FieldType } from "@/lib/db/schema";
import type { ActionState } from "@/modules/admin/state";
import { FIELD_TYPE_LABELS, FILE_KINDS, MAX_FIELDS, MAX_FILE_MB, type FileKind } from "@/modules/recruitment/form-schema";
import { saveForm, setFormStatus } from "@/modules/recruitment/forms-actions";

export type BuilderField = {
  id?: string;
  key: string;
  type: FieldType;
  label: string;
  help: string;
  required: boolean;
  options: string[];
  config: FieldConfig;
};

type Row = BuilderField & { uid: string };

const TYPES = Object.entries(FIELD_TYPE_LABELS) as [FieldType, string][];
const uid = () => Math.random().toString(36).slice(2);

function blank(type: FieldType = "text"): Row {
  return {
    uid: uid(),
    key: "",
    type,
    label: "",
    help: "",
    required: false,
    options: type === "select" || type === "multiselect" ? ["", ""] : [],
    config: type === "file" ? { accept: "documents", maxMb: MAX_FILE_MB } : {},
  };
}

/** Number input that stores undefined when empty. */
function NumberIn({ label, value, onChange, min, max }: { label: string; value?: number; onChange: (v?: number) => void; min?: number; max?: number }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="input"
        type="number"
        min={min}
        max={max}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
      />
    </div>
  );
}

function QuestionEditor({
  row,
  index,
  count,
  update,
  move,
  remove,
}: {
  row: Row;
  index: number;
  count: number;
  update: (patch: Partial<Row>) => void;
  move: (dir: -1 | 1) => void;
  remove: () => void;
}) {
  const id = useId();
  const choice = row.type === "select" || row.type === "multiselect";
  const n = index + 1;
  return (
    <li className="a-card" aria-label={`Question ${n}`}>
      <div className="a-card-h">
        <h3 style={{ margin: 0, fontSize: 15 }}>
          {n}. {row.label || "New question"}
        </h3>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => move(-1)} disabled={index === 0} aria-label={`Move question ${n} up`}>
            ↑
          </button>
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => move(1)} disabled={index === count - 1} aria-label={`Move question ${n} down`}>
            ↓
          </button>
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={remove} aria-label={`Remove question ${n}`}>
            Remove
          </button>
        </div>
      </div>
      <div className="a-fields">
        <div className="a-row2">
          <div className="field">
            <label htmlFor={`${id}-label`}>Question</label>
            <input id={`${id}-label`} className="input" value={row.label} maxLength={200} onChange={(e) => update({ label: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-type`}>Answer type</label>
            <select
              id={`${id}-type`}
              className="input"
              value={row.type}
              onChange={(e) => {
                const type = e.target.value as FieldType;
                const c = type === "select" || type === "multiselect";
                update({
                  type,
                  options: c ? (row.options.length ? row.options : ["", ""]) : [],
                  config: type === "file" ? { accept: "documents", maxMb: MAX_FILE_MB } : {},
                });
              }}
            >
              {TYPES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor={`${id}-help`}>Help text</label>
          <input id={`${id}-help`} className="input" value={row.help} maxLength={300} onChange={(e) => update({ help: e.target.value })} />
        </div>
        {choice ? (
          <div className="field">
            <label htmlFor={`${id}-opts`}>Choices</label>
            <span id={`${id}-opts-h`} className="a-hint">
              One per line, at least two.
            </span>
            <textarea
              id={`${id}-opts`}
              className="input"
              rows={4}
              aria-describedby={`${id}-opts-h`}
              value={row.options.join("\n")}
              onChange={(e) => update({ options: e.target.value.split("\n") })}
            />
          </div>
        ) : null}
        {row.type === "multiselect" ? (
          <NumberIn label="Most choices allowed" value={row.config.maxChoices} min={1} max={30} onChange={(v) => update({ config: { ...row.config, maxChoices: v } })} />
        ) : null}
        {row.type === "number" ? (
          <div className="a-row2">
            <NumberIn label="Minimum" value={row.config.min} onChange={(v) => update({ config: { ...row.config, min: v } })} />
            <NumberIn label="Maximum" value={row.config.max} onChange={(v) => update({ config: { ...row.config, max: v } })} />
          </div>
        ) : null}
        {row.type === "text" || row.type === "textarea" ? (
          <NumberIn
            label="Longest answer (characters)"
            value={row.config.maxLength}
            min={1}
            max={row.type === "text" ? 1000 : 10000}
            onChange={(v) => update({ config: { ...row.config, maxLength: v } })}
          />
        ) : null}
        {row.type === "file" ? (
          <div className="a-row2">
            <div className="field">
              <label htmlFor={`${id}-acc`}>Accepts</label>
              <select
                id={`${id}-acc`}
                className="input"
                value={row.config.accept ?? "documents"}
                onChange={(e) => update({ config: { ...row.config, accept: e.target.value as FileKind } })}
              >
                {(Object.keys(FILE_KINDS) as FileKind[]).map((k) => (
                  <option key={k} value={k}>
                    {FILE_KINDS[k].label}
                  </option>
                ))}
              </select>
            </div>
            <NumberIn
              label={`Largest file (MB, up to ${MAX_FILE_MB})`}
              value={row.config.maxMb}
              min={1}
              max={MAX_FILE_MB}
              onChange={(v) => update({ config: { ...row.config, maxMb: v } })}
            />
          </div>
        ) : null}
        <label className="a-check">
          <input type="checkbox" checked={row.required} onChange={(e) => update({ required: e.target.checked })} />
          <span>{row.type === "consent" ? "Must be ticked" : "Required"}</span>
        </label>
      </div>
    </li>
  );
}

/**
 * The form builder. Name, fixed fields (name, email, privacy consent) and an ordered list of
 * questions. Saved as one payload; the server checks it again (formDefSchema).
 */
export function FormBuilder({
  formId,
  name: initialName,
  description: initialDescription,
  fields,
  status,
}: {
  formId: string | null;
  name: string;
  description: string;
  fields: BuilderField[];
  status?: "active" | "archived";
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [rows, setRows] = useState<Row[]>(() => fields.map((f) => ({ ...f, uid: uid() })));
  const [state, setState] = useState<ActionState>({ status: "idle" });
  const [pending, start] = useTransition();
  const banner = useRef<HTMLDivElement>(null);
  const id = useId();

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, dir: -1 | 1) =>
    setRows((r) => {
      const j = i + dir;
      if (j < 0 || j >= r.length) return r;
      const next = [...r];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const done = (res: ActionState) => {
    setState(res);
    if (res.status === "ok" && res.redirectTo) router.replace(res.redirectTo);
    else router.refresh();
    requestAnimationFrame(() => banner.current?.focus());
  };

  const save = () =>
    start(async () => {
      const payload = {
        name,
        description,
        fields: rows.map((row) => ({
          id: row.id,
          key: row.key,
          type: row.type,
          label: row.label,
          help: row.help,
          required: row.required,
          options: row.options.map((o) => o.trim()).filter(Boolean),
          config: Object.fromEntries(Object.entries(row.config).filter(([, v]) => v !== undefined && !Number.isNaN(v))),
        })),
      };
      done(await saveForm(formId, payload));
    });

  return (
    <div className="a-editor">
      <div className="a-stack">
        <div ref={banner} tabIndex={-1} role={state.status === "error" ? "alert" : "status"} style={{ outline: "none" }}>
          {state.status !== "idle" ? (
            <p className="a-banner" data-tone={state.status === "ok" ? "ok" : "error"} style={{ margin: 0 }}>
              {state.message}
            </p>
          ) : null}
        </div>
        <section className="a-card" aria-labelledby={`${id}-basics`}>
          <div className="a-card-h">
            <h2 id={`${id}-basics`}>Form</h2>
          </div>
          <div className="a-fields">
            <div className="field">
              <label htmlFor={`${id}-name`}>Name</label>
              <span id={`${id}-name-h`} className="a-hint">
                For you only, e.g. “Design roles”.
              </span>
              <input id={`${id}-name`} className="input" value={name} maxLength={120} aria-describedby={`${id}-name-h`} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-desc`}>Notes</label>
              <textarea id={`${id}-desc`} className="input" rows={2} maxLength={400} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>
        </section>

        <p className="a-hint" style={{ margin: 0 }}>
          Every form starts with full name and email and ends with the privacy notice checkbox. Add the questions in between.
        </p>

        <ol className="a-stack" style={{ listStyle: "none", margin: 0, padding: 0 }} aria-label="Questions">
          {rows.map((row, i) => (
            <QuestionEditor
              key={row.uid}
              row={row}
              index={i}
              count={rows.length}
              update={(p) => update(i, p)}
              move={(d) => move(i, d)}
              remove={() => setRows((r) => r.filter((_, j) => j !== i))}
            />
          ))}
        </ol>
        <div>
          <button type="button" className="btn bs a-btn" disabled={rows.length >= MAX_FIELDS} onClick={() => setRows((r) => [...r, blank()])}>
            Add a question
          </button>
        </div>
      </div>

      <aside className="a-card a-side-panel" aria-label="Save">
        <div className="a-card-h">
          <h2>Save</h2>
          {status ? (
            <span className="a-pill" data-tone={status === "active" ? "ok" : undefined}>
              {status === "active" ? "Active" : "Archived"}
            </span>
          ) : null}
        </div>
        <div className="a-fields" style={{ gap: 12 }}>
          <button type="button" className="btn bp a-btn" disabled={pending} onClick={save}>
            {formId ? "Save form" : "Create form"}
          </button>
          <p className="a-hint" style={{ margin: 0 }}>
            {rows.length} question{rows.length === 1 ? "" : "s"}. Past applications keep the questions they answered.
          </p>
          {formId && status ? (
            <button
              type="button"
              className="btn bs a-btn"
              disabled={pending}
              onClick={() => {
                if (status === "active" && !window.confirm("Archive this form? Roles using it go back to the default questions.")) return;
                start(async () => done(await setFormStatus(formId, status === "active" ? "archived" : "active")));
              }}
            >
              {status === "active" ? "Archive form" : "Restore form"}
            </button>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
