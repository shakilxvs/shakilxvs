"use client";

import { useId, useState } from "react";
import { CLOUD_BASE } from "@/lib/cloudinary-cloud";
import { cropStep } from "@/lib/image-frame";
import { emptyValues, type Field, type ImageValue, type LinkValue } from "@/modules/site/fields";
import type { MediaItem } from "@/modules/media/actions";
import { CharCount } from "../controls/char-count";
import { RichTextInput } from "../form/markdown-field";
import { MediaPicker } from "../media-picker";
import { ImageAdjust } from "./image-adjust";
import { usePeopleOptions } from "./people-options";

/**
 * Controlled editor for a Field[] spec (page sections, site globals). The same spec builds the
 * server's Zod schema, so what this shows is what the server accepts. `errors` maps a dotted
 * path ("items.0.href") to a message.
 */
export type Errors = Record<string, string>;
type Value = Record<string, unknown>;

export function FieldsEditor({
  fields,
  value,
  onChange,
  errors = {},
  path = "",
}: {
  fields: readonly Field[];
  value: Value;
  onChange: (next: Value) => void;
  errors?: Errors;
  path?: string;
}) {
  return (
    <div className="a-fields">
      {fields.map((f) => (
        <FieldInput
          key={f.key}
          field={f}
          value={value[f.key]}
          onChange={(v) => onChange({ ...value, [f.key]: v })}
          errors={errors}
          path={path ? `${path}.${f.key}` : f.key}
        />
      ))}
    </div>
  );
}

function Shell({ id, field, error, children }: { id: string; field: Field; error?: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <label id={`${id}-label`} htmlFor={field.kind === "markdown" ? undefined : id}>
        {field.label}
      </label>
      {field.hint ? (
        <span id={`${id}-hint`} className="a-hint">
          {field.hint}
        </span>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-err`} className="a-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const described = (id: string, f: Field, error?: string) =>
  [f.hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;

function FieldInput({
  field: f,
  value,
  onChange,
  errors,
  path,
}: {
  field: Field;
  value: unknown;
  onChange: (v: unknown) => void;
  errors: Errors;
  path: string;
}) {
  const id = useId();
  const error = errors[path];
  const common = { id, "aria-invalid": error ? true : undefined, "aria-describedby": described(id, f, error) } as const;
  switch (f.kind) {
    case "text":
    case "url":
      return (
        <Shell id={id} field={f} error={error}>
          <input
            {...common}
            className="input"
            value={String(value ?? "")}
            maxLength={f.kind === "text" ? (f.max ?? 300) : 600}
            placeholder={f.kind === "text" ? f.placeholder : "/about or https://…"}
            onChange={(e) => onChange(e.target.value)}
          />
        </Shell>
      );
    case "markdown":
      return (
        <Shell id={id} field={f} error={error}>
          <RichTextInput
            value={String(value ?? "")}
            onChange={onChange}
            labelId={`${id}-label`}
            describedBy={common["aria-describedby"]}
            invalid={Boolean(error)}
            maxLength={f.max ?? 40000}
          />
        </Shell>
      );
    case "textarea": {
      const text = String(value ?? "");
      const max = f.max ?? 4000;
      return (
        <Shell id={id} field={f} error={error}>
          <textarea {...common} className="input" style={{ "--rows": f.rows ?? 3 } as React.CSSProperties} rows={f.rows ?? 3} value={text} maxLength={max} onChange={(e) => onChange(e.target.value)} />
          <CharCount length={text.length} max={max} />
        </Shell>
      );
    }
    case "lines":
      return (
        <Shell id={id} field={f} error={error}>
          <textarea
            {...common}
            className="input"
            rows={Math.max(2, ((value as string[]) ?? []).length + 1)}
            value={((value as string[]) ?? []).join("\n")}
            onChange={(e) => onChange(e.target.value.split("\n"))}
            onBlur={(e) =>
              onChange(
                e.target.value
                  .split("\n")
                  .map((l) => l.trim())
                  .filter(Boolean),
              )
            }
          />
          <span className="a-hint">One per line.</span>
        </Shell>
      );
    case "link": {
      const v = (value as LinkValue) ?? { label: "", href: "" };
      return (
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ padding: 0, marginBottom: 8 }}>{f.label}</legend>
          {f.hint ? <span className="a-hint">{f.hint}</span> : null}
          <div className="a-row2">
            <label className="field" style={{ fontSize: 14 }}>
              Text
              <input className="input" value={v.label} maxLength={120} onChange={(e) => onChange({ ...v, label: e.target.value })} />
            </label>
            <label className="field" style={{ fontSize: 14 }}>
              Link
              <input
                className="input"
                value={v.href}
                maxLength={600}
                placeholder="/contact"
                aria-invalid={errors[`${path}.href`] ? true : undefined}
                onChange={(e) => onChange({ ...v, href: e.target.value })}
              />
            </label>
          </div>
          {errors[`${path}.href`] || error ? <p className="a-err">{errors[`${path}.href`] ?? error}</p> : null}
        </fieldset>
      );
    }
    case "image":
      return <ImageInput field={f} value={value as ImageValue} onChange={onChange} error={error} />;
    case "select":
      return (
        <Shell id={id} field={f} error={error}>
          <select {...common} className="input" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Shell>
      );
    case "person":
      return <PersonInput id={id} field={f} value={String(value ?? "")} onChange={onChange} error={error} common={common} />;
    case "bool":
      return (
        <label className="a-check">
          <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
          <span>
            {f.label}
            {f.hint ? <span className="a-hint"> {f.hint}</span> : null}
          </span>
        </label>
      );
    case "number":
      return (
        <Shell id={id} field={f} error={error}>
          <input
            {...common}
            type="number"
            className="input"
            min={f.min}
            max={f.max}
            value={Number(value ?? 0)}
            onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
          />
        </Shell>
      );
    case "color":
      return (
        <Shell id={id} field={f} error={error}>
          <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="color" aria-label={`${f.label} picker`} value={String(value || "#000000")} onChange={(e) => onChange(e.target.value)} />
            <input
              {...common}
              className="input"
              value={String(value ?? "")}
              maxLength={7}
              placeholder={f.optional ? "Not set" : undefined}
              onChange={(e) => onChange(e.target.value)}
            />
            {f.optional && value ? (
              <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => onChange("")}>
                Clear<span className="sr-only"> {f.label}</span>
              </button>
            ) : null}
          </span>
        </Shell>
      );
    case "list":
      return <ListInput field={f} value={(value as Value[]) ?? []} onChange={onChange} errors={errors} path={path} />;
  }
}

/** A team member picker: the people the editor was given, or a handle field when there are none. */
function PersonInput({
  id,
  field: f,
  value,
  onChange,
  error,
  common,
}: {
  id: string;
  field: Field;
  value: string;
  onChange: (v: unknown) => void;
  error?: string;
  common: Record<string, unknown>;
}) {
  const people = usePeopleOptions();
  return (
    <Shell id={id} field={f} error={error}>
      {people.length ? (
        <select {...common} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Pick someone</option>
          {people.some((p) => p.value === value) || !value ? null : <option value={value}>{value} (not on the Team page)</option>}
          {people.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      ) : (
        <input {...common} className="input" value={value} maxLength={40} placeholder="Team handle, e.g. shakil" onChange={(e) => onChange(e.target.value)} />
      )}
    </Shell>
  );
}

function ImageInput({
  field,
  value,
  onChange,
  error,
}: {
  field: Field;
  value: ImageValue;
  onChange: (v: ImageValue) => void;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [adjust, setAdjust] = useState(false);
  const crop = value ? cropStep(value, 240 / 168) : undefined;
  const thumb = value?.path ? `${CLOUD_BASE}/${crop ? `${crop}/` : ""}c_fill,w_240,h_168,f_auto,q_auto/${value.path}` : "";
  const adjusted = Boolean(value?.crop || value?.focus);
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ padding: 0, marginBottom: 8 }}>{field.label}</legend>
      {field.hint ? <span className="a-hint">{field.hint}</span> : null}
      <div className="a-img">
        <span
          className="a-img-thumb"
          style={{ backgroundImage: thumb ? `url("${thumb}")` : undefined }}
          role="img"
          aria-label={value ? `Selected: ${value.alt || value.path}` : "No image selected"}
        />
        <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setOpen(true)}>
              {value ? "Replace" : "Choose or upload"}
              <span className="sr-only"> {field.label}</span>
            </button>
            {value ? (
              <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setAdjust(true)}>
                {adjusted ? "Crop and focus (set)" : "Crop and focus"}
                <span className="sr-only"> {field.label}</span>
              </button>
            ) : null}
            {value ? (
              <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => onChange(null)}>
                Remove<span className="sr-only"> {field.label}</span>
              </button>
            ) : null}
          </div>
          {value ? (
            <label className="field" style={{ fontSize: 14 }}>
              Alt text
              <input className="input" value={value.alt} maxLength={300} placeholder="What the image shows" onChange={(e) => onChange({ ...value, alt: e.target.value })} />
            </label>
          ) : null}
        </div>
      </div>
      {error ? <p className="a-err">{error}</p> : null}
      <MediaPicker
        open={open}
        onClose={() => setOpen(false)}
        // A new file starts uncropped: the old crop belonged to the old picture.
        onPick={(it: MediaItem) => onChange({ path: it.path, alt: it.alt || value?.alt || "", width: it.width ?? 1600, height: it.height ?? 1000 })}
      />
      {value && adjust ? <ImageAdjust image={value} onClose={() => setAdjust(false)} onChange={onChange} /> : null}
    </fieldset>
  );
}

function ListInput({
  field,
  value,
  onChange,
  errors,
  path,
}: {
  field: Extract<Field, { kind: "list" }>;
  value: Value[];
  onChange: (v: Value[]) => void;
  errors: Errors;
  path: string;
}) {
  const max = field.max ?? 50;
  const item = field.itemLabel ?? "Item";
  const move = (i: number, d: -1 | 1) => {
    const next = [...value];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ padding: 0, marginBottom: 8 }}>{field.label}</legend>
      {field.hint ? <span className="a-hint">{field.hint}</span> : null}
      {errors[path] ? <p className="a-err">{errors[path]}</p> : null}
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {value.map((v, i) => (
          <li key={i} className="a-card" style={{ padding: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
              <strong style={{ fontSize: 14, flex: 1 }}>
                {item} {i + 1}
              </strong>
              <button type="button" className="a-icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${item} ${i + 1} up`}>
                ↑
              </button>
              <button
                type="button"
                className="a-icon-btn"
                disabled={i === value.length - 1}
                onClick={() => move(i, 1)}
                aria-label={`Move ${item} ${i + 1} down`}
              >
                ↓
              </button>
              <button
                type="button"
                className="a-icon-btn"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
                aria-label={`Remove ${item} ${i + 1}`}
              >
                ×
              </button>
            </div>
            <FieldsEditor fields={field.fields} value={v} onChange={(nv) => onChange(value.map((x, j) => (j === i ? nv : x)))} errors={errors} path={`${path}.${i}`} />
          </li>
        ))}
      </ol>
      {value.length < max ? (
        <button type="button" className="btn bs a-btn a-btn-sm" style={{ alignSelf: "flex-start", marginTop: 8 }} onClick={() => onChange([...value, emptyValues(field.fields)])}>
          Add {item.toLowerCase()}
        </button>
      ) : null}
    </fieldset>
  );
}

/** Turns server errors [{path, message}] into the map FieldsEditor reads. */
export function errorMap(list: { path: string; message: string }[] | undefined, prefix = ""): Errors {
  const out: Errors = {};
  for (const e of list ?? []) out[prefix ? `${prefix}.${e.path}` : e.path] ??= e.message;
  return out;
}
