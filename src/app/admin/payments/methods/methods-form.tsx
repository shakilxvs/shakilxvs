"use client";

import { confirmDialog } from "@/components/admin/controls/confirm";
import { useId, useRef, useState } from "react";
import { MediaPicker } from "@/components/admin/media-picker";
import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { CLOUD_BASE } from "@/lib/cloudinary-cloud";
import type { PaymentMethodConfig } from "@/lib/db/schema/content";
import { savePaymentMethods } from "@/modules/payments/admin-actions";
import { fieldsToText, MAX_METHODS, textToFields } from "@/modules/payments/methods";
import { PAY_ICONS, payIconPath } from "@/modules/payments/pay-icons";
import { Toggle } from "@/components/admin/controls/toggle";

type Edit = Omit<PaymentMethodConfig, "steps" | "fields"> & {
  steps: string;
  fields: string;
  uid: number;
  fresh?: boolean;
};

/** `uid` only keys the list; DOM ids come from useId, so the server and the browser agree. */
const toEdit = (m: PaymentMethodConfig, uid: number): Edit => ({ ...m, steps: m.steps.join("\n"), fields: fieldsToText(m.fields), uid });
const fromEdit = (e: Edit): PaymentMethodConfig => {
  const { uid, fresh, ...m } = e;
  void uid;
  void fresh;
  return {
    ...m,
    steps: m.steps
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    fields: textToFields(m.fields),
  };
};

const iconSlug = (url?: string) => /^\/pay-icons\/([a-z0-9-]+)\.svg$/.exec(url ?? "")?.[1] ?? "";

/** Logo or QR: a built-in icon (logos only) or an image from the media library. */
function ImagePick({ id, label, value, set, icons }: { id: string; label: string; value?: string; set: (v: string) => void; icons?: boolean }) {
  const [open, setOpen] = useState(false);
  const builtIn = iconSlug(value);
  return (
    <div className="field">
      <span id={`${id}-l`} style={{ fontWeight: 600 }}>
        {label}
      </span>
      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <span className="p-thumb" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of a Cloudinary or /pay-icons image */}
          {value ? <img src={value} alt="" /> : null}
        </span>
        {icons ? (
          <select
            className="input"
            style={{ width: "auto", minWidth: 0 }}
            aria-label={`${label}: built-in icon`}
            value={builtIn}
            onChange={(e) => set(e.target.value ? payIconPath(e.target.value) : "")}
          >
            <option value="">{value && !builtIn ? "Uploaded image" : "No built-in icon"}</option>
            {PAY_ICONS.map((i) => (
              <option key={i.slug} value={i.slug}>
                {i.title}
              </option>
            ))}
          </select>
        ) : null}
        <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setOpen(true)} aria-describedby={`${id}-l`}>
          {value && !builtIn ? "Change image" : "Choose image"}
        </button>
        {value ? (
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => set("")} aria-describedby={`${id}-l`}>
            Remove
          </button>
        ) : null}
      </div>
      <MediaPicker open={open} onClose={() => setOpen(false)} onPick={(it) => set(`${CLOUD_BASE}/${it.path}`)} />
    </div>
  );
}

function Method({
  m,
  i,
  n,
  set,
  move,
  archive,
  remove,
}: {
  m: Edit;
  i: number;
  n: number;
  set: (p: Partial<Edit>) => void;
  move: (d: -1 | 1) => void;
  archive: () => void;
  remove: () => void;
}) {
  const id = useId();
  const name = m.label || `Method ${i + 1}`;
  const cur = (c: "USD" | "BDT", on: boolean) =>
    set({
      currencies: on ? [...new Set([...m.currencies, c])] : m.currencies.filter((x) => x !== c),
    });
  return (
    <details className="p-method" open={m.fresh} aria-label={name}>
      <summary className="p-method-sum">
        <span className="p-thumb" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- admin preview */}
          {m.logoUrl ? <img src={m.logoUrl} alt="" /> : null}
        </span>
        <strong>{name}</strong>
        <span className="a-hint">{m.currencies.join(" · ")}</span>
        {m.enabled ? null : (
          <span className="a-pill" data-tone="warn">
            Hidden
          </span>
        )}
      </summary>
      <div className="a-stack" style={{ paddingTop: 14 }}>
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
          <Toggle label="Shown to payers" checked={m.enabled} onChange={(on) => set({ enabled: on })} />
          {(["USD", "BDT"] as const).map((c) => (
            <label key={c} className="a-check">
              <input type="checkbox" checked={m.currencies.includes(c)} onChange={(e) => cur(c, e.target.checked)} />
              <span>Takes {c}</span>
            </label>
          ))}
        </div>
        <div className="p-row">
          <ImagePick id={`${id}-logo`} label="Logo" value={m.logoUrl} set={(v) => set({ logoUrl: v })} icons />
          <ImagePick id={`${id}-qr`} label="QR code" value={m.qrUrl} set={(v) => set({ qrUrl: v })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-fields`}>Payment details</label>
          <span className="a-hint">One per line, as “Label: value”. A “# Heading” line starts a group, like “# Receiver&apos;s info”. Payers get a copy button for each.</span>
          <textarea
            id={`${id}-fields`}
            className="input"
            rows={Math.min(14, Math.max(4, m.fields.split("\n").length + 1))}
            value={m.fields}
            onChange={(e) => set({ fields: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-steps`}>Steps</label>
          <span className="a-hint">
            One per line. {"{ref}"}, {"{amount}"} and {"{currency}"} are filled in.
          </span>
          <textarea id={`${id}-steps`} className="input" rows={4} value={m.steps} onChange={(e) => set({ steps: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-link`}>Pay link (optional)</label>
          <input
            id={`${id}-link`}
            className="input"
            type="url"
            inputMode="url"
            placeholder="https://"
            value={m.link ?? ""}
            maxLength={500}
            onChange={(e) => set({ link: e.target.value })}
            aria-describedby={`${id}-link-h`}
          />
          <span id={`${id}-link-h`} className="a-hint">
            Shows a “Pay with {m.label || "…"}” button, for PayPal.me or a Wise or Payoneer request.
          </span>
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
          <button type="button" className="btn bs a-btn a-btn-sm" disabled={i === 0} onClick={() => move(-1)} aria-label={`Move ${name} up`}>
            Move up
          </button>
          <button type="button" className="btn bs a-btn a-btn-sm" disabled={i === n - 1} onClick={() => move(1)} aria-label={`Move ${name} down`}>
            Move down
          </button>
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={archive} aria-label={`Archive ${name}`}>
            Archive
          </button>
          <DeleteButton name={name} remove={remove} />
        </div>
      </div>
    </details>
  );
}

function DeleteButton({ name, remove }: { name: string; remove: () => void }) {
  return (
    <button
      type="button"
      className="btn bs a-btn a-btn-sm"
      aria-label={`Delete ${name}`}
      onClick={async () => {
        if (await confirmDialog({ title: `Delete ${name}?`, body: "Old proofs keep its name. Archive it instead to keep it for later.", confirmLabel: "Delete", tone: "danger" })) remove();
      }}
    >
      Delete
    </button>
  );
}

export function MethodsForm({ initial }: { initial: PaymentMethodConfig[] }) {
  const [list, setList] = useState<Edit[]>(() => initial.map((m, i) => toEdit(m, i)));
  const seq = useRef(initial.length);
  const active = list.filter((m) => !m.archived);
  const archived = list.filter((m) => m.archived);
  const patch = (uid: number, p: Partial<Edit>) => setList((l) => l.map((m) => (m.uid === uid ? { ...m, ...p } : m)));
  const drop = (uid: number) => setList((l) => l.filter((m) => m.uid !== uid));
  /** Moves among the active methods; archived ones keep their place at the end. */
  const move = (uid: number, d: -1 | 1) =>
    setList((l) => {
      const act = l.filter((m) => !m.archived);
      const i = act.findIndex((m) => m.uid === uid);
      const j = i + d;
      if (i < 0 || j < 0 || j >= act.length) return l;
      [act[i], act[j]] = [act[j]!, act[i]!];
      return [...act, ...l.filter((m) => m.archived)];
    });
  const add = () =>
    setList((l) => {
      const act = l.filter((m) => !m.archived);
      const fresh: Edit = {
        key: `method-${l.length + 1}`,
        label: "",
        currencies: ["USD"],
        enabled: false,
        steps: "",
        fields: "",
        note: "",
        txLabel: "Transaction ID",
        warning: "",
        uid: ++seq.current,
        fresh: true,
      };
      return [...act, fresh, ...l.filter((m) => m.archived)];
    });

  return (
    <EditorForm action={savePaymentMethods} aria-label="Payment methods">
      <input type="hidden" name="methods" value={JSON.stringify([...active, ...archived].map(fromEdit))} />
      <div className="a-stack">
        <p className="a-hint" style={{ margin: 0 }}>
          Payers see the shown methods in this order. Changes, archiving and deleting apply when you press Save methods.
        </p>
        {active.map((m, i) => (
          <Method
            key={m.uid}
            m={m}
            i={i}
            n={active.length}
            set={(p) => patch(m.uid, p)}
            move={(d) => move(m.uid, d)}
            archive={() => patch(m.uid, { archived: true })}
            remove={() => drop(m.uid)}
          />
        ))}
        {active.length === 0 ? <p className="a-hint">No active methods. Add one, or restore an archived one.</p> : null}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="btn bs a-btn" disabled={list.length >= MAX_METHODS} onClick={add}>
            Add method
          </button>
          <SubmitButton intent="save">Save methods</SubmitButton>
        </div>
        {archived.length ? (
          <section className="a-card" aria-labelledby="pm-archived">
            <div className="a-card-h">
              <h2 id="pm-archived">Archived</h2>
            </div>
            <ul className="a-card-b p-archived">
              {archived.map((m) => (
                <li key={m.uid}>
                  <span className="p-thumb" aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element -- admin preview */}
                    {m.logoUrl ? <img src={m.logoUrl} alt="" /> : null}
                  </span>
                  <strong>{m.label || m.key}</strong>
                  <span className="a-hint">Hidden from payers. Old proofs still name it.</span>
                  <span style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
                    <button type="button" className="btn bs a-btn a-btn-sm" aria-label={`Restore ${m.label || m.key}`} onClick={() => patch(m.uid, { archived: false })}>
                      Restore
                    </button>
                    <DeleteButton name={m.label || m.key} remove={() => drop(m.uid)} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </EditorForm>
  );
}
