"use client";

import { useState } from "react";
import { useFieldError } from "@/components/admin/form/editor-form";

export type VariantRow = { id?: string; size: string; colour: string; sku: string; stock: string };

/**
 * Sizes and colours with SKU and stock. Leave stock empty for "not tracked" (always available).
 * Removing a row archives it, so past orders keep their link. Sent as JSON.
 */
export function VariantsField({ defaultValue }: { defaultValue: VariantRow[] }) {
  const error = useFieldError("variants");
  const blank: VariantRow = { size: "", colour: "", sku: "", stock: "" };
  const [rows, setRows] = useState<VariantRow[]>(defaultValue.length ? defaultValue : [blank]);
  const set = (i: number, patch: Partial<VariantRow>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const total = rows.reduce((n, r) => n + (r.stock.trim() === "" ? 0 : Number(r.stock) || 0), 0);
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <legend style={{ padding: 0, marginBottom: 8 }}>Sizes, colours and stock</legend>
      <span className="a-hint">One row per kind you sell. Leave size and colour empty if there is only one kind. Stock goes down when you confirm an order.</span>
      <input type="hidden" name="variants" value={JSON.stringify(rows)} />
      <div className="a-tbl-wrap">
        <table className="a-tbl a-tbl-inputs">
          <thead>
            <tr>
              <th>Size</th>
              <th>Colour</th>
              <th>SKU</th>
              <th>Stock</th>
              <th>
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.id ?? `n${i}`}>
                <td>
                  <input className="input" aria-label={`Row ${i + 1} size`} placeholder="M" size={6} value={row.size} maxLength={30} onChange={(e) => set(i, { size: e.target.value })} />
                </td>
                <td>
                  <input className="input" aria-label={`Row ${i + 1} colour`} placeholder="Ink" size={6} value={row.colour} maxLength={30} onChange={(e) => set(i, { colour: e.target.value })} />
                </td>
                <td>
                  <input className="input" aria-label={`Row ${i + 1} SKU`} placeholder="TEE-M-INK" size={6} value={row.sku} maxLength={60} onChange={(e) => set(i, { sku: e.target.value.toUpperCase() })} />
                </td>
                <td>
                  <input
                    className="input"
                    aria-label={`Row ${i + 1} stock`}
                    placeholder="Not tracked"
                    inputMode="numeric"
                    value={row.stock}
                    onChange={(e) => set(i, { stock: e.target.value.replace(/[^\d]/g, "").slice(0, 6) })}
                    style={{ maxWidth: 120 }}
                  />
                </td>
                <td>
                  <button type="button" className="a-icon-btn" aria-label={`Remove row ${i + 1}`} onClick={() => setRows((r) => (r.length > 1 ? r.filter((_, j) => j !== i) : [blank]))}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        {rows.length < 40 ? (
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setRows((r) => [...r, blank])}>
            Add row
          </button>
        ) : null}
        <span className="a-hint">{total} in tracked stock</span>
      </div>
      {error ? <p className="a-err">{error}</p> : null}
    </fieldset>
  );
}
