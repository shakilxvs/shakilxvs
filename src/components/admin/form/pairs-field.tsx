"use client";

import { useId, useRef, useState } from "react";
import { useAutoGrow } from "../controls/char-count";
import { useFieldError } from "./editor-form";

type Pair = { title: string; text: string };

/** The text half of a long row: a box that grows with its sentence instead of cutting it off. */
function PairText({ label, placeholder, value, max, onChange }: { label: string; placeholder: string; value: string; max: number; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useAutoGrow(ref);
  return <textarea ref={ref} className="input" rows={1} aria-label={label} placeholder={placeholder} value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} />;
}

/**
 * Repeatable title + text rows (e.g. "What it covers", hiring steps). Sent as JSON. `multiline`
 * is for sentences (answers, steps): each row stacks its title over a text box that grows.
 * Without it both halves are one-line inputs, for short values like a label and a link.
 */
export function PairsField({
  name,
  label,
  hint,
  defaultValue,
  titleLabel = "Title",
  textLabel = "Text",
  max = 12,
  titleMax = 120,
  textMax = 400,
  multiline = false,
}: {
  name: string;
  label: string;
  hint?: string;
  defaultValue?: readonly Pair[] | null;
  titleLabel?: string;
  textLabel?: string;
  max?: number;
  titleMax?: number;
  textMax?: number;
  multiline?: boolean;
}) {
  const id = useId();
  const error = useFieldError(name);
  const [rows, setRows] = useState<Pair[]>(defaultValue?.length ? [...defaultValue] : [{ title: "", text: "" }]);
  const update = (i: number, k: keyof Pair, v: string) => setRows((r) => r.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }} aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend style={{ padding: 0, marginBottom: 8 }}>{label}</legend>
      {hint ? (
        <span id={`${id}-hint`} className="a-hint">
          {hint}
        </span>
      ) : null}
      <input type="hidden" name={name} value={JSON.stringify(rows.filter((r) => r.title.trim() || r.text.trim()))} />
      <div className={multiline ? "a-pairs a-pairs-long" : "a-pairs"}>
        {rows.map((row, i) => (
          <div className="a-pair" key={i}>
            <input className="input" aria-label={`${titleLabel} ${i + 1}`} placeholder={titleLabel} value={row.title} maxLength={titleMax} onChange={(e) => update(i, "title", e.target.value)} />
            {multiline ? (
              <PairText label={`${textLabel} ${i + 1}`} placeholder={textLabel} value={row.text} max={textMax} onChange={(v) => update(i, "text", v)} />
            ) : (
              <input className="input" aria-label={`${textLabel} ${i + 1}`} placeholder={textLabel} value={row.text} maxLength={textMax} onChange={(e) => update(i, "text", e.target.value)} />
            )}
            <button type="button" className="a-icon-btn" aria-label={`Remove row ${i + 1}`} onClick={() => setRows((r) => (r.length > 1 ? r.filter((_, j) => j !== i) : [{ title: "", text: "" }]))}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        ))}
      </div>
      {rows.length < max ? (
        <button type="button" className="btn bs a-btn a-btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setRows((r) => [...r, { title: "", text: "" }])}>
          Add row
        </button>
      ) : null}
      {error ? <p className="a-err">{error}</p> : null}
    </fieldset>
  );
}
