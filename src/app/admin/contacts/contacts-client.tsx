"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { confirmDialog } from "@/components/admin/controls/confirm";
import { EmptyState, fmtDate, type EmptyIcon } from "@/components/admin/ui";
import { bulkContacts, exportSelectedContacts, importContactRows, previewContactImport, syncKlaviyoBatch } from "@/modules/contacts/admin-actions";
import { planImport, type ImportPlan } from "@/modules/contacts/csv";
import { sourceLabel } from "@/modules/contacts/rules";
import { CONTACT_TYPES, type ContactType } from "@/modules/contacts/types";

export type Row = { id: string; email: string; name: string; type: ContactType; source: string; klaviyoHold: boolean; lastSeenAt: string };

const TYPE_LABEL: Record<ContactType, string> = { general: "General", applicant: "Applicant", client: "Client" };
const TYPE_TONE: Record<ContactType, string | undefined> = { general: undefined, applicant: "accent", client: "ok" };
/** Most addresses one composed email takes (one more goes in To). */
const EMAIL_MAX = 49;
const BULK_MAX = 500;

export function TypePill({ type }: { type: ContactType }) {
  return (
    <span className="a-pill" data-tone={TYPE_TONE[type]}>
      {TYPE_LABEL[type]}
    </span>
  );
}

/** Quiet marker for a contact kept out of Klaviyo. */
export function HoldMark() {
  return (
    <span className="ct-hold" title="Kept out of Klaviyo. Only you see this contact, in Admin.">
      Admin only
    </span>
  );
}

function download(csv: string, filename: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The list with row checkboxes, select-all and the bulk bar (type, Klaviyo, export, email, delete). */
export function ContactsTable({ rows, total, empty, emptyIcon }: { rows: Row[]; total: number; empty: string; emptyIcon: EmptyIcon }) {
  const router = useRouter();
  const [chosen, setPicked] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [bulkType, setBulkType] = useState<ContactType>("client");
  const [pending, start] = useTransition();
  const all = useRef<HTMLInputElement>(null);

  // A new list (filter, search, refresh) counts only the picks still on it.
  const picked = useMemo(() => {
    const ids = new Set(rows.map((r) => r.id));
    return new Set([...chosen].filter((id) => ids.has(id)));
  }, [rows, chosen]);

  const n = picked.size;
  useEffect(() => {
    if (!all.current) return;
    all.current.checked = n > 0 && n === rows.length;
    all.current.indeterminate = n > 0 && n < rows.length;
  }, [n, rows.length]);

  const toggle = (id: string, on: boolean) =>
    setPicked(() => {
      const next = new Set(picked);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const selected = rows.filter((r) => picked.has(r.id));
  const tooMany = n > BULK_MAX;
  const run = (fn: () => Promise<void>) => start(fn);

  const changeType = () =>
    run(async () => {
      const res = await bulkContacts({ intent: "type", ids: [...picked], type: bulkType });
      setMsg({ tone: res.ok ? "ok" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  const klaviyo = (intent: "send" | "hold") =>
    run(async () => {
      const res = await bulkContacts({ intent, ids: [...picked] });
      setMsg({ tone: res.ok ? "ok" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  const remove = async () => {
    const ok = await confirmDialog({
      title: n === 1 ? "Delete this contact for good?" : `Delete these ${n} contacts for good?`,
      body: "They leave the email list. Their applications, inquiries, invoices and orders stay. If they get in touch again, they come back.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!ok) return;
    run(async () => {
      const res = await bulkContacts({ intent: "delete", ids: [...picked] });
      setMsg({ tone: res.ok ? "ok" : "error", text: res.message });
      if (res.ok) {
        setPicked(new Set());
        router.refresh();
      }
    });
  };
  const exportPicked = () =>
    run(async () => {
      const res = await exportSelectedContacts([...picked]);
      if (!res.ok) return setMsg({ tone: "error", text: res.message });
      download(res.csv, `contacts-selected-${new Date().toISOString().slice(0, 10)}.csv`);
      setMsg({ tone: "ok", text: `Exported ${res.count} ${res.count === 1 ? "contact" : "contacts"}.` });
    });
  const emailHref = `/admin/email/compose?bcc=${encodeURIComponent(selected.map((r) => r.email).join(","))}`;

  const banner = (
    <div aria-live="polite">
      {msg ? (
        <p className="a-banner" role={msg.tone === "error" ? "alert" : "status"} data-tone={msg.tone} style={{ margin: "0 0 12px" }}>
          {msg.text}
        </p>
      ) : null}
    </div>
  );

  if (!rows.length) {
    return (
      <>
        {banner}
        <section className="a-card" aria-label="Contacts">
          <EmptyState icon={emptyIcon}>{empty}</EmptyState>
        </section>
      </>
    );
  }

  return (
    <>
      {banner}
      {n ? (
        <div className="a-bulk-bar ct-bulk" role="toolbar" aria-label="Selected contacts">
          <strong className="ct-bulk-n">{n === 1 ? "1 selected" : `${n} selected`}</strong>
          <div className="ct-bulk-type">
            <label className="ct-sr" htmlFor="ct-bulk-type">
              New type
            </label>
            <div className="a-select a-select-native">
              <select id="ct-bulk-type" className="input" value={bulkType} onChange={(e) => setBulkType(e.target.value as ContactType)} disabled={pending}>
                {CONTACT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
              <svg className="a-select-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M7 10l5 5 5-5" />
              </svg>
            </div>
            <button type="button" className="btn bs a-btn a-btn-sm" onClick={changeType} disabled={pending || tooMany}>
              Set type
            </button>
          </div>
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => klaviyo("send")} disabled={pending || tooMany} title="Clears the hold and syncs them to Klaviyo now">
            Send to Klaviyo
          </button>
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => klaviyo("hold")} disabled={pending || tooMany} title="Keeps them in Admin only, never sent to Klaviyo">
            Keep out of Klaviyo
          </button>
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={exportPicked} disabled={pending || tooMany}>
            Export CSV
          </button>
          {n <= EMAIL_MAX ? (
            <Link className="btn bs a-btn a-btn-sm" href={emailHref} title="Opens the composer with them in Bcc, so they don't see each other">
              Email selected
            </Link>
          ) : (
            <span className="a-hint">Pick up to {EMAIL_MAX} to email them</span>
          )}
          <button type="button" className="btn bs a-btn a-btn-sm a-danger" onClick={remove} disabled={pending || tooMany}>
            Delete
          </button>
          <button type="button" className="btn bs a-btn a-btn-sm ct-bulk-clear" onClick={() => setPicked(new Set())} disabled={pending}>
            Clear
          </button>
          {tooMany ? <span className="a-hint">Pick up to {BULK_MAX} at a time.</span> : null}
        </div>
      ) : null}
      <section className="a-card" aria-label="Contacts">
        <div className="a-tbl-wrap">
          <table className="a-tbl ct-tbl">
            <thead>
              <tr>
                <th className="a-check-col">
                  <input
                    ref={all}
                    type="checkbox"
                    aria-label={`Select all ${rows.length} shown`}
                    onChange={(e) => setPicked(e.currentTarget.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                  />
                </th>
                <th>Contact</th>
                <th>Type</th>
                <th className="ct-col-source">Source</th>
                <th className="ct-col-seen">Last seen</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} data-picked={picked.has(r.id) ? "" : undefined}>
                  <td className="a-check-col">
                    <input type="checkbox" checked={picked.has(r.id)} onChange={(e) => toggle(r.id, e.currentTarget.checked)} aria-label={`Select ${r.name || r.email}`} />
                  </td>
                  <td className="ct-who">
                    <Link href={`/admin/contacts/${r.id}`}>{r.name || r.email}</Link>
                    {r.name ? <span className="a-sub" title={r.email}>{r.email}</span> : null}
                  </td>
                  <td>
                    <span className="ct-type">
                      <TypePill type={r.type} />
                      {r.klaviyoHold ? <HoldMark /> : null}
                    </span>
                  </td>
                  <td className="ct-col-source">{sourceLabel(r.source)}</td>
                  <td className="a-when ct-col-seen">{fmtDate(r.lastSeenAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="a-hint ct-foot">
          {rows.length < total ? `Showing ${rows.length} of ${total}.` : `${total} ${total === 1 ? "contact" : "contacts"}.`} Export CSV takes every contact in this view.
        </p>
      </section>
    </>
  );
}

type Preview = { plan: Extract<ImportPlan, { ok: true }>; existing: number; file: string };

type Stage =
  | { step: "pick" }
  | { step: "checking" }
  | { step: "preview"; p: Preview }
  | { step: "saving"; p: Preview; done: number; total: number }
  | { step: "done"; created: number; updated: number; unchanged: number; skipped: number; hold: boolean };

const CHUNK = 1000;
const MAX_BYTES = 20 * 1024 * 1024;

/** "Import CSV": pick a file and a default type, see what would change, then confirm. */
export function ImportButton() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const uid = useId();
  const [type, setType] = useState<ContactType>("general");
  const [hold, setHold] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [stage, setStage] = useState<Stage>({ step: "pick" });
  const [error, setError] = useState("");

  const reset = () => {
    setText(null);
    setFileName("");
    setStage({ step: "pick" });
    setError("");
    if (fileInput.current) fileInput.current.value = "";
  };
  const open = () => {
    reset();
    setHold(false);
    dialog.current?.showModal();
  };
  const close = () => {
    dialog.current?.close();
    if (stage.step === "done") router.refresh();
  };

  const onFile = async (f: File | undefined) => {
    setError("");
    setStage({ step: "pick" });
    if (!f) return setText(null);
    if (f.size > MAX_BYTES) {
      setText(null);
      return setError("That file is over 20 MB. Split it and import the parts.");
    }
    setFileName(f.name);
    setText(await f.text());
  };

  const check = async () => {
    if (!text) return setError("Pick a CSV file first.");
    const plan = planImport(text, type);
    if (!plan.ok) return setError(plan.message);
    if (!plan.rows.length) return setError(plan.invalid.length ? "No valid emails in this file." : "No contacts in this file.");
    setStage({ step: "checking" });
    const res = await previewContactImport(plan.rows.map((r) => r.email));
    if (!res.ok) {
      setStage({ step: "pick" });
      return setError(res.message);
    }
    setStage({ step: "preview", p: { plan, existing: res.existing, file: fileName } });
  };

  const save = async () => {
    if (stage.step !== "preview") return;
    const p = stage.p;
    const rows = p.plan.rows;
    const parts = Math.ceil(rows.length / CHUNK);
    const sum = { created: 0, updated: 0, unchanged: 0, skipped: p.plan.invalid.length + p.plan.duplicates, hold };
    for (let i = 0; i < parts; i++) {
      setStage({ step: "saving", p, done: i * CHUNK, total: rows.length });
      const res = await importContactRows({ rows: rows.slice(i * CHUNK, (i + 1) * CHUNK), part: i + 1, parts, hold });
      if (!res.ok) {
        setError(`${res.message}${i ? ` The first ${i * CHUNK} rows were saved.` : ""}`);
        setStage({ step: "done", ...sum });
        return;
      }
      sum.created += res.result.created;
      sum.updated += res.result.updated;
      sum.unchanged += res.result.unchanged;
      sum.skipped += res.result.skipped;
    }
    setStage({ step: "done", ...sum });
  };

  const busy = stage.step === "checking" || stage.step === "saving";

  return (
    <>
      <button type="button" className="btn bs a-btn" onClick={open}>
        Import CSV
      </button>
      <dialog ref={dialog} className="a-dialog ct-dialog" aria-labelledby={`${uid}-t`} onCancel={(e) => busy && e.preventDefault()} onClose={() => stage.step === "done" && router.refresh()}>
        <div className="ct-dialog-b">
          <h2 id={`${uid}-t`}>Import contacts</h2>
          {stage.step === "done" ? (
            <>
              <p className="a-banner" role="status" data-tone="ok" style={{ margin: 0 }}>
                Imported. {stage.created} new, {stage.updated} updated{stage.unchanged ? `, ${stage.unchanged} already up to date` : ""}
                {stage.skipped ? `, ${stage.skipped} skipped` : ""}.{stage.hold && stage.created ? " New ones are kept out of Klaviyo, in Admin only." : ""}
              </p>
              {error ? (
                <p className="a-banner" role="alert" data-tone="error" style={{ margin: 0 }}>
                  {error}
                </p>
              ) : null}
              <div className="ct-dialog-act">
                <button type="button" className="btn bp a-btn" onClick={close}>
                  Done
                </button>
              </div>
            </>
          ) : stage.step === "preview" || stage.step === "saving" ? (
            <ImportPreview stage={stage} type={type} hold={hold} onHold={setHold} error={error} onBack={reset} onSave={save} />
          ) : (
            <>
              <p className="a-hint" style={{ margin: 0 }}>
                Any CSV with an Email column. Name (or First name and Last name), Phone and Type columns are read too; other columns are ignored. Nothing is saved until you confirm.
              </p>
              <div className="field">
                <label htmlFor={`${uid}-f`}>CSV file</label>
                <input ref={fileInput} id={`${uid}-f`} className="input ct-file" type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.currentTarget.files?.[0])} disabled={busy} />
              </div>
              <fieldset className="field ct-types">
                <legend>Who are they?</legend>
                <span className="a-hint">For rows without their own Type. Known contacts only move up (General → Applicant → Client), and never past a type you set by hand.</span>
                <div className="seg" role="radiogroup" aria-label="Default type">
                  {CONTACT_TYPES.map((t) => (
                    <label key={t} className="sg ct-radio">
                      <input type="radio" name={`${uid}-type`} value={t} checked={type === t} onChange={() => setType(t)} disabled={busy} />
                      {t === "general" ? "General" : t === "applicant" ? "Applicants" : "Clients"}
                    </label>
                  ))}
                </div>
              </fieldset>
              {error ? (
                <p className="a-err" role="alert" style={{ margin: 0 }}>
                  {error}
                </p>
              ) : null}
              <div className="ct-dialog-act">
                <button type="button" className="btn bs a-btn" onClick={close} disabled={busy}>
                  Cancel
                </button>
                <button type="button" className="btn bp a-btn" onClick={check} disabled={busy || !text}>
                  {stage.step === "checking" ? "Checking…" : "Preview"}
                </button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}

function ImportPreview({
  stage,
  type,
  hold,
  onHold,
  error,
  onBack,
  onSave,
}: {
  stage: Extract<Stage, { step: "preview" | "saving" }>;
  type: ContactType;
  hold: boolean;
  onHold: (on: boolean) => void;
  error: string;
  onBack: () => void;
  onSave: () => void;
}) {
  const p = stage.p;
  const { plan, existing } = p;
  const fresh = plan.rows.length - existing;
  const saving = stage.step === "saving";
  const label = type === "general" ? "General" : type === "applicant" ? "Applicants" : "Clients";
  const holdId = useId();
  return (
    <>
      <p style={{ margin: 0 }}>
        <strong>{p.file || "Your file"}</strong>: default type <strong>{label}</strong>.
      </p>
      <dl className="ct-counts" aria-label="What the import would do">
        <div>
          <dt>New</dt>
          <dd>{fresh}</dd>
        </div>
        <div>
          <dt>Already here</dt>
          <dd>{existing}</dd>
        </div>
        <div>
          <dt>Invalid, skipped</dt>
          <dd>{plan.invalid.length}</dd>
        </div>
        <div>
          <dt>Duplicates in file</dt>
          <dd>{plan.duplicates}</dd>
        </div>
      </dl>
      <p className="a-hint" style={{ margin: 0 }}>
        Columns read: {plan.columns.join(", ")}. Contacts already here keep their name, phone and any type you set; blanks are filled in.
      </p>
      {plan.invalid.length ? (
        <details className="ct-invalid">
          <summary>
            {plan.invalid.length} {plan.invalid.length === 1 ? "row" : "rows"} without a valid email
          </summary>
          <ul>
            {plan.invalid.slice(0, 100).map((r) => (
              <li key={r.line}>
                Line {r.line}: {r.value ? <code>{r.value}</code> : <span className="a-hint">empty</span>}
              </li>
            ))}
            {plan.invalid.length > 100 ? <li className="a-hint">…and {plan.invalid.length - 100} more</li> : null}
          </ul>
        </details>
      ) : null}
      <div className="ct-hold-opt">
        <label className="a-check">
          <input type="checkbox" checked={hold} onChange={(e) => onHold(e.currentTarget.checked)} disabled={saving} aria-describedby={`${holdId}-hint`} />
          <span>Keep these out of Klaviyo</span>
        </label>
        <p id={`${holdId}-hint`} className="a-hint">
          New contacts from this file stay in Admin only until you send them to Klaviyo. Contacts already here keep their own setting.
        </p>
      </div>
      {error ? (
        <p className="a-err" role="alert" style={{ margin: 0 }}>
          {error}
        </p>
      ) : null}
      <div className="ct-dialog-act">
        <button type="button" className="btn bs a-btn" onClick={onBack} disabled={saving}>
          Back
        </button>
        <button type="button" className="btn bp a-btn" onClick={onSave} disabled={saving}>
          {saving ? `Saving… ${stage.done} of ${stage.total}` : `Import ${plan.rows.length} ${plan.rows.length === 1 ? "contact" : "contacts"}`}
        </button>
      </div>
    </>
  );
}

type SyncStage =
  | { step: "ready" }
  | { step: "running"; done: number; total: number; failed: number }
  | { step: "done"; done: number; failed: number; stopped: boolean };

/** "Sync all to Klaviyo": every contact not kept out of it, as a Klaviyo profile, about 3 a second, with progress. */
export function KlaviyoSyncButton({ total, held = 0 }: { total: number; held?: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stop = useRef(false);
  const uid = useId();
  const [stage, setStage] = useState<SyncStage>({ step: "ready" });
  const [error, setError] = useState("");
  const running = stage.step === "running";
  const minutes = Math.max(1, Math.ceil(total / 3 / 60));

  const open = () => {
    setStage({ step: "ready" });
    setError("");
    dialog.current?.showModal();
  };

  const start = async () => {
    stop.current = false;
    setError("");
    let after: string | null = null;
    let done = 0;
    let failed = 0;
    setStage({ step: "running", done, total, failed });
    do {
      const res = await syncKlaviyoBatch({ after, done });
      if (!res.ok) {
        setError(res.message);
        setStage(done ? { step: "done", done, failed, stopped: true } : { step: "ready" });
        return;
      }
      done = res.done;
      failed += res.failed;
      after = res.after;
      setStage({ step: "running", done, total: Math.max(res.total, done), failed });
    } while (after && !stop.current);
    setStage({ step: "done", done, failed, stopped: Boolean(after) });
  };

  return (
    <>
      <button type="button" className="btn bs a-btn" onClick={open}>
        Sync all to Klaviyo
      </button>
      <dialog ref={dialog} className="a-dialog ct-dialog" aria-labelledby={`${uid}-t`} onCancel={(e) => running && e.preventDefault()}>
        <div className="ct-dialog-b">
          <h2 id={`${uid}-t`}>Sync all to Klaviyo</h2>
          {stage.step === "ready" ? (
            <p style={{ margin: 0 }}>
              Sends all {total} {total === 1 ? "contact" : "contacts"} to Klaviyo as profiles, with their type as Contact Type. Nobody is subscribed. New contacts and type changes already sync on their own; use this
              once to catch up.
            </p>
          ) : null}
          {stage.step === "ready" && held > 0 ? (
            <p className="a-hint" style={{ margin: 0 }}>
              {held} kept out of Klaviyo {held === 1 ? "stays" : "stay"} in Admin only and {held === 1 ? "is" : "are"} skipped.
            </p>
          ) : null}
          {stage.step === "ready" && total > 0 ? (
            <p className="a-hint" style={{ margin: 0 }}>
              About 3 a second, so roughly {minutes} {minutes === 1 ? "minute" : "minutes"}. Keep this page open until it finishes.
            </p>
          ) : null}
          {stage.step === "running" ? (
            <>
              <progress className="ct-progress" max={stage.total || 1} value={stage.done} aria-label="Sync progress" />
              <p role="status" style={{ margin: 0 }}>
                Synced {stage.done} of {stage.total}
                {stage.failed ? `, ${stage.failed} failed` : ""}. Keep this page open.
              </p>
            </>
          ) : null}
          {stage.step === "done" ? (
            <p className="a-banner" role="status" data-tone={stage.failed ? "error" : "ok"} style={{ margin: 0 }}>
              {stage.stopped ? "Stopped." : "Done."} {stage.done - stage.failed} synced to Klaviyo
              {stage.failed ? `, ${stage.failed} failed (run it again to retry)` : ""}.
            </p>
          ) : null}
          {error ? (
            <p className="a-err" role="alert" style={{ margin: 0 }}>
              {error}
            </p>
          ) : null}
          <div className="ct-dialog-act">
            {stage.step === "ready" ? (
              <>
                <button type="button" className="btn bs a-btn" onClick={() => dialog.current?.close()}>
                  Cancel
                </button>
                <button type="button" className="btn bp a-btn" onClick={start} disabled={!total}>
                  Start sync
                </button>
              </>
            ) : stage.step === "running" ? (
              <button type="button" className="btn bs a-btn" onClick={() => (stop.current = true)}>
                Stop
              </button>
            ) : (
              <button type="button" className="btn bp a-btn" onClick={() => dialog.current?.close()}>
                Done
              </button>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
