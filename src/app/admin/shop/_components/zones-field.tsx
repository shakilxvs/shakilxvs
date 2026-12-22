"use client";

import { useState } from "react";
import { useFieldError } from "@/components/admin/form/editor-form";

export type ZoneRow = { code: string; name: string; fee: string; eta: string; active: boolean };

/** Delivery areas with flat fees (e.g. Inside Dhaka, Outside Dhaka). Sent as JSON. */
export function ZonesField({ defaultValue }: { defaultValue: ZoneRow[] }) {
  const error = useFieldError("zones");
  const [rows, setRows] = useState<ZoneRow[]>(defaultValue.length ? defaultValue : [{ code: "", name: "", fee: "", eta: "", active: true }]);
  const set = (i: number, patch: Partial<ZoneRow>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const codeFrom = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ padding: 0, marginBottom: 8 }}>Delivery areas</legend>
      <span className="a-hint">A flat fee per area. Turning an area off hides it at checkout; past orders keep theirs.</span>
      <input type="hidden" name="zones" value={JSON.stringify(rows.filter((r) => r.name.trim()).map((r) => ({ ...r, code: r.code || codeFrom(r.name) })))} />
      <div className="a-pairs">
        {rows.map((row, i) => (
          <div key={i} className="a-pair" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,.8fr) minmax(0,1fr) auto auto" }}>
            <input className="input" aria-label={`Area ${i + 1} name`} placeholder="Inside Dhaka" value={row.name} maxLength={60} onChange={(e) => set(i, { name: e.target.value })} />
            <input className="input" aria-label={`Area ${i + 1} fee`} placeholder="Fee" inputMode="decimal" value={row.fee} onChange={(e) => set(i, { fee: e.target.value })} />
            <input className="input" aria-label={`Area ${i + 1} delivery time`} placeholder="1–2 days" value={row.eta} maxLength={40} onChange={(e) => set(i, { eta: e.target.value })} />
            <label className="a-check" style={{ whiteSpace: "nowrap" }}>
              <input type="checkbox" checked={row.active} onChange={(e) => set(i, { active: e.target.checked })} />
              <span>On</span>
            </label>
            <button type="button" className="a-icon-btn" aria-label={`Remove area ${i + 1}`} onClick={() => setRows((r) => (r.length > 1 ? r.filter((_, j) => j !== i) : r))}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        ))}
      </div>
      {rows.length < 12 ? (
        <button type="button" className="btn bs a-btn a-btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setRows((r) => [...r, { code: "", name: "", fee: "", eta: "", active: true }])}>
          Add area
        </button>
      ) : null}
      {error ? <p className="a-err">{error}</p> : null}
    </fieldset>
  );
}
