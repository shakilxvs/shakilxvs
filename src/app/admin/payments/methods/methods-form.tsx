"use client";

import { useState } from "react";
import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import type { PaymentMethodConfig } from "@/lib/db/schema/content";
import { savePaymentMethods } from "@/modules/payments/admin-actions";

type Edit = Omit<PaymentMethodConfig, "steps" | "fields"> & { steps: string; fields: string };

const toEdit = (m: PaymentMethodConfig): Edit => ({ ...m, steps: m.steps.join("\n"), fields: m.fields.map((f) => `${f.label}: ${f.value}`).join("\n") });
const fromEdit = (m: Edit): PaymentMethodConfig => ({
  ...m,
  steps: m.steps.split("\n").map((s) => s.trim()).filter(Boolean),
  fields: m.fields
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf(":");
      return i < 0 ? { label: l, value: "" } : { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() };
    }),
});

function Method({ m, i, n, set, move, remove }: { m: Edit; i: number; n: number; set: (p: Partial<Edit>) => void; move: (d: -1 | 1) => void; remove: () => void }) {
  const id = `pm-${i}`;
  const cur = (c: "USD" | "BDT", on: boolean) => set({ currencies: on ? [...new Set([...m.currencies, c])] : m.currencies.filter((x) => x !== c) });
  return (
    <fieldset className="p-method a-stack" style={{ margin: 0 }}>
      <legend style={{ fontWeight: 700, padding: "0 6px" }}>{m.label || `Method ${i + 1}`}</legend>
      <div className="p-row">
        <div className="field">
          <label htmlFor={`${id}-label`}>Name</label>
          <input id={`${id}-label`} className="input" value={m.label} maxLength={40} onChange={(e) => set({ label: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-key`}>Key</label>
          <input id={`${id}-key`} className="input" value={m.key} maxLength={30} onChange={(e) => set({ key: e.target.value.toLowerCase() })} aria-describedby={`${id}-key-h`} />
          <span id={`${id}-key-h`} className="a-hint">
            Stored on proofs. Don&apos;t change it once used.
          </span>
        </div>
      </div>
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
        <label className="a-check">
          <input type="checkbox" checked={m.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
          <span>Shown on pay pages</span>
        </label>
        {(["USD", "BDT"] as const).map((c) => (
          <label key={c} className="a-check">
            <input type="checkbox" checked={m.currencies.includes(c)} onChange={(e) => cur(c, e.target.checked)} />
            <span>Takes {c}</span>
          </label>
        ))}
      </div>
      <div className="field">
        <label htmlFor={`${id}-fields`}>Payment details</label>
        <span className="a-hint">One per line, as “Label: value”. Clients get a copy button for each.</span>
        <textarea id={`${id}-fields`} className="input" rows={4} value={m.fields} onChange={(e) => set({ fields: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-steps`}>Steps</label>
        <span className="a-hint">One per line. {"{ref}"}, {"{amount}"} and {"{currency}"} are filled in.</span>
        <textarea id={`${id}-steps`} className="input" rows={4} value={m.steps} onChange={(e) => set({ steps: e.target.value })} />
      </div>
      <div className="p-row">
        <div className="field">
          <label htmlFor={`${id}-tx`}>Transaction ID label</label>
          <input id={`${id}-tx`} className="input" value={m.txLabel} maxLength={60} onChange={(e) => set({ txLabel: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-warn`}>Warning (optional)</label>
          <input id={`${id}-warn`} className="input" value={m.warning} maxLength={200} onChange={(e) => set({ warning: e.target.value })} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-note`}>Note (fees, timing)</label>
        <input id={`${id}-note`} className="input" value={m.note} maxLength={300} onChange={(e) => set({ note: e.target.value })} />
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn bs a-btn a-btn-sm" disabled={i === 0} onClick={() => move(-1)}>
          Move up
        </button>
        <button type="button" className="btn bs a-btn a-btn-sm" disabled={i === n - 1} onClick={() => move(1)}>
          Move down
        </button>
        <button
          type="button"
          className="btn bs a-btn a-btn-sm"
          onClick={() => {
            if (window.confirm(`Remove ${m.label || "this method"}? Old proofs keep their method name.`)) remove();
          }}
        >
          Remove
        </button>
      </div>
    </fieldset>
  );
}

export function MethodsForm({ initial }: { initial: PaymentMethodConfig[] }) {
  const [list, setList] = useState<Edit[]>(initial.map(toEdit));
  const set = (i: number) => (p: Partial<Edit>) => setList(list.map((m, j) => (j === i ? { ...m, ...p } : m)));
  const move = (i: number) => (d: -1 | 1) => {
    const next = list.slice();
    const [m] = next.splice(i, 1);
    next.splice(i + d, 0, m!);
    setList(next);
  };
  return (
    <EditorForm action={savePaymentMethods} aria-label="Payment methods">
      <input type="hidden" name="methods" value={JSON.stringify(list.map(fromEdit))} />
      <div className="a-stack">
        {list.map((m, i) => (
          <Method key={i} m={m} i={i} n={list.length} set={set(i)} move={move(i)} remove={() => setList(list.filter((_, j) => j !== i))} />
        ))}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn bs a-btn"
            disabled={list.length >= 12}
            onClick={() => setList([...list, { key: `method-${list.length + 1}`, label: "", currencies: ["USD"], enabled: false, steps: "", fields: "", note: "", txLabel: "Transaction ID", warning: "" }])}
          >
            Add method
          </button>
          <SubmitButton intent="save">Save methods</SubmitButton>
        </div>
      </div>
    </EditorForm>
  );
}
