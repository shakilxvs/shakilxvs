"use client";

import { useId, useState } from "react";
import {
  EditorForm,
  SubmitButton,
  useFieldError,
} from "@/components/admin/form/editor-form";
import {
  CheckboxField,
  SelectField,
  TextArea,
  TextField,
} from "@/components/admin/form/fields";
import { saveInvoice } from "@/modules/payments/admin-actions";
import {
  computeTotals,
  formatMoney,
  isCurrency,
  parseAmount,
  parsePercent,
  parseQuantity,
  type Currency,
} from "@/modules/payments/money";

export type Line = { description: string; quantity: string; unit: string };

export type InvoiceFormValues = {
  id: string;
  clientId: string;
  title: string;
  currency: Currency;
  issueDate: string;
  dueDate: string;
  discount: string;
  taxRate: string;
  notes: string;
  emailCheck: boolean;
  items: Line[];
};

const blank = (): Line => ({ description: "", quantity: "1", unit: "" });

function Lines({
  lines,
  setLines,
  currency,
}: {
  lines: Line[];
  setLines: (l: Line[]) => void;
  currency: Currency;
}) {
  const error = useFieldError("items");
  const id = useId();
  const set = (i: number, patch: Partial<Line>) =>
    setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <fieldset
      className="p-lines"
      style={{ border: 0, padding: 0, margin: 0 }}
      aria-describedby={error ? `${id}-err` : undefined}
    >
      <legend style={{ fontWeight: 600, marginBottom: 8 }}>Line items</legend>
      <div className="p-line p-line-h" aria-hidden="true">
        <span>Description</span>
        <span>Qty</span>
        <span>Unit price</span>
        <span className="p-num">Amount</span>
        <span />
      </div>
      {lines.map((l, i) => {
        const q = parseQuantity(l.quantity || "1");
        const u = parseAmount(l.unit, currency);
        const amount =
          q !== null && u !== null
            ? computeTotals([{ quantity: q, unitMinor: u }], 0, 0).subtotalMinor
            : null;
        return (
          <div className="p-line" key={i}>
            <input
              className="input"
              aria-label={`Line ${i + 1} description`}
              value={l.description}
              maxLength={300}
              placeholder="What this line covers"
              onChange={(e) => set(i, { description: e.target.value })}
            />
            <input
              className="input"
              aria-label={`Line ${i + 1} quantity`}
              inputMode="decimal"
              value={l.quantity}
              maxLength={12}
              onChange={(e) => set(i, { quantity: e.target.value })}
            />
            <input
              className="input"
              aria-label={`Line ${i + 1} unit price`}
              inputMode="decimal"
              value={l.unit}
              maxLength={20}
              placeholder="0.00"
              onChange={(e) => set(i, { unit: e.target.value })}
            />
            <span className="p-num" aria-label={`Line ${i + 1} amount`}>
              {amount === null ? "–" : formatMoney(amount, currency)}
            </span>
            <button
              type="button"
              className="btn bs a-btn a-btn-sm"
              aria-label={`Remove line ${i + 1}`}
              disabled={lines.length === 1}
              onClick={() => setLines(lines.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </div>
        );
      })}
      <div>
        <button
          type="button"
          className="btn bs a-btn a-btn-sm"
          onClick={() => setLines([...lines, blank()])}
          disabled={lines.length >= 50}
        >
          Add line
        </button>
      </div>
      {error ? (
        <p id={`${id}-err`} className="a-err">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function InvoiceForm({
  v,
  clients,
}: {
  v: InvoiceFormValues;
  clients: { id: string; name: string; company: string }[];
}) {
  const [lines, setLines] = useState<Line[]>(
    v.items.length ? v.items : [blank()],
  );
  const [currency, setCurrency] = useState<Currency>(v.currency);
  const [discount, setDiscount] = useState(v.discount);
  const [taxRate, setTaxRate] = useState(v.taxRate);

  const parsed = lines
    .map((l) => ({
      quantity: parseQuantity(l.quantity || "1"),
      unitMinor: parseAmount(l.unit, currency),
    }))
    .filter(
      (l): l is { quantity: number; unitMinor: number } =>
        l.quantity !== null && l.unitMinor !== null,
    );
  const t = computeTotals(
    parsed,
    parseAmount(discount, currency) ?? 0,
    parsePercent(taxRate) ?? 0,
  );

  return (
    <EditorForm action={saveInvoice} aria-label="Invoice">
      <input type="hidden" name="id" value={v.id} />
      <input type="hidden" name="items" value={JSON.stringify(lines)} />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card">
            <div className="a-card-h">
              <h2>Bill to</h2>
            </div>
            <div className="a-card-b a-stack">
              <SelectField
                name="clientId"
                label="Client"
                required
                defaultValue={v.clientId}
                options={[
                  { value: "", label: "Pick a client" },
                  ...clients.map((c) => ({
                    value: c.id,
                    label: c.company ? `${c.name} (${c.company})` : c.name,
                  })),
                ]}
              />
              <TextField
                name="title"
                label="Title (optional)"
                hint="Shown on the pay page, like “Website build, phase 1”."
                defaultValue={v.title}
                maxLength={160}
              />
            </div>
          </section>
          <section className="a-card">
            <div className="a-card-h">
              <h2>Lines</h2>
            </div>
            <div className="a-card-b a-stack">
              <Lines lines={lines} setLines={setLines} currency={currency} />
              <div className="p-row">
                <div className="field">
                  <label htmlFor="inv-discount">Discount ({currency})</label>
                  <input
                    id="inv-discount"
                    className="input"
                    name="discount"
                    inputMode="decimal"
                    value={discount}
                    maxLength={20}
                    placeholder="0.00"
                    onChange={(e) => setDiscount(e.target.value)}
                  />
                  <DiscountError />
                </div>
                <div className="field">
                  <label htmlFor="inv-tax">Tax (%)</label>
                  <input
                    id="inv-tax"
                    className="input"
                    name="taxRate"
                    inputMode="decimal"
                    value={taxRate}
                    maxLength={8}
                    placeholder="0"
                    onChange={(e) => setTaxRate(e.target.value)}
                  />
                  <TaxError />
                </div>
              </div>
              <dl className="p-totals" aria-label="Totals" aria-live="polite">
                <dt>Subtotal</dt>
                <dd>{formatMoney(t.subtotalMinor, currency)}</dd>
                {t.discountMinor ? (
                  <>
                    <dt>Discount</dt>
                    <dd>−{formatMoney(t.discountMinor, currency)}</dd>
                  </>
                ) : null}
                {t.taxMinor ? (
                  <>
                    <dt>Tax</dt>
                    <dd>{formatMoney(t.taxMinor, currency)}</dd>
                  </>
                ) : null}
                <dt className="p-grand">Total</dt>
                <dd className="p-grand">
                  {formatMoney(t.totalMinor, currency)}
                </dd>
              </dl>
            </div>
          </section>
          <section className="a-card">
            <div className="a-card-h">
              <h2>Notes</h2>
            </div>
            <div className="a-card-b">
              <TextArea
                name="notes"
                label="Notes for the client"
                hint="Printed on the invoice and shown on the pay page."
                defaultValue={v.notes}
                rows={3}
                maxLength={2000}
              />
            </div>
          </section>
        </div>
        <aside className="a-stack a-side-panel">
          <section className="a-card">
            <div className="a-card-h">
              <h2>Terms</h2>
            </div>
            <div className="a-card-b a-stack">
              <div className="field">
                <label htmlFor="inv-cur">Currency</label>
                <select
                  id="inv-cur"
                  className="input"
                  name="currency"
                  value={currency}
                  onChange={(e) =>
                    isCurrency(e.target.value) && setCurrency(e.target.value)
                  }
                >
                  <option value="USD">USD</option>
                  <option value="BDT">BDT</option>
                </select>
              </div>
              <TextField
                name="issueDate"
                label="Issue date"
                type="date"
                defaultValue={v.issueDate}
              />
              <TextField
                name="dueDate"
                label="Due date"
                type="date"
                required
                defaultValue={v.dueDate}
              />
              <CheckboxField
                name="emailCheck"
                label="Ask for the billing email on the pay page"
                hint="The link alone isn't enough: the client also types the email this invoice is billed to."
                defaultChecked={v.emailCheck}
              />
            </div>
          </section>
          <section className="a-card">
            <div className="a-card-b a-stack" style={{ padding: 20 }}>
              <SubmitButton intent="save" variant="bs">
                Save draft
              </SubmitButton>
              <SubmitButton
                intent="issue"
                confirm="Save and issue? The client gets an email with the pay link, and the lines can't be edited after this."
              >
                Save and issue
              </SubmitButton>
              <p className="a-hint" style={{ margin: 0 }}>
                Drafts stay private. Issuing emails the client the pay link.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </EditorForm>
  );
}

function DiscountError() {
  const e = useFieldError("discount");
  return e ? <p className="a-err">{e}</p> : null;
}
function TaxError() {
  const e = useFieldError("taxRate");
  return e ? <p className="a-err">{e}</p> : null;
}
