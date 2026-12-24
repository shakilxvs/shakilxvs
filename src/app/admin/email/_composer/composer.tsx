"use client";

import { confirmDialog, confirmThenSubmit } from "@/components/admin/controls/confirm";
import { DateTimeInput } from "@/components/admin/controls/date-time-input";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { EditorForm, useFieldError, useFormPending } from "@/components/admin/form/editor-form";
import { MediaPicker } from "@/components/admin/media-picker";
import { composeAction, previewCompose } from "@/modules/email/composer-actions";
import type { Block } from "@/modules/email/rich";
import type { EmailAttachment } from "@/modules/email/schema";
import { RichEditor, type EditorHandle } from "./editor";
import { PreviewPane } from "./preview";
import { RecipientField, type Contact } from "./recipients";

export type ComposerDraft = {
  id: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  preheader: string;
  body: Block[];
  signatureId: string | null;
  attachments: EmailAttachment[];
};
export type SignatureOption = { id: string; label: string; isDefault: boolean };
export type TemplateOption = { id: string; name: string; subject: string; preheader: string; body: Block[]; signatureId: string | null };

const MB = 1024 * 1024;
const size = (b: number) => (b ? (b >= MB ? `${(b / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`) : "");

/** `datetime-local` value for a Date, in the browser's time zone. */
function localInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * The composer: addresses, subject and preview text, the writing page, signature and attachments,
 * with a live preview beside it. One form; the button pressed decides what happens (intent).
 */
export function Composer({
  contacts,
  signatures,
  templates,
  draft,
  defaultSignatureId,
  testTo,
  replyTo,
  prefillTo = [],
  prefillBcc = [],
}: {
  contacts: Contact[];
  signatures: SignatureOption[];
  templates: TemplateOption[];
  draft: ComposerDraft | null;
  defaultSignatureId: string;
  testTo: string | null;
  replyTo: string;
  prefillTo?: string[];
  prefillBcc?: string[];
}) {
  const editor = useRef<EditorHandle>(null);
  const [to, setTo] = useState<string[]>(draft?.to ?? prefillTo);
  const [cc, setCc] = useState<string[]>(draft?.cc ?? []);
  const [bcc, setBcc] = useState<string[]>(draft?.bcc ?? prefillBcc);
  const [showCc, setShowCc] = useState(!!draft?.cc.length);
  const [showBcc, setShowBcc] = useState(!!(draft ? draft.bcc.length : prefillBcc.length));
  const [subject, setSubject] = useState(draft?.subject ?? "");
  const [preheader, setPreheader] = useState(draft?.preheader ?? "");
  const [signatureId, setSignatureId] = useState(draft ? (draft.signatureId ?? "") : defaultSignatureId);
  const [attachments, setAttachments] = useState<EmailAttachment[]>(draft?.attachments ?? []);
  const [body, setBody] = useState(() => JSON.stringify(draft?.body ?? []));
  const [picker, setPicker] = useState(false);
  const [when, setWhen] = useState("");
  const [scheduling, setScheduling] = useState(false);
  const [bounds, setBounds] = useState({ min: "", max: "" });

  const onBody = useCallback((blocks: Block[]) => setBody(JSON.stringify(blocks)), []);
  const render = useCallback(
    (scheme: "light" | "dark", device: "desktop" | "mobile") => previewCompose({ subject, preheader, body, signatureId, scheme, device }),
    [subject, preheader, body, signatureId],
  );
  const watch = useMemo(() => JSON.stringify([subject, preheader, body, signatureId]), [subject, preheader, body, signatureId]);

  const scheduledFor = useMemo(() => {
    const t = when ? new Date(when) : null;
    return t && Number.isFinite(t.getTime()) ? t.toISOString() : "";
  }, [when]);

  const applyTemplate = async (id: string) => {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    if (!editor.current?.isEmpty() && !(await confirmDialog({ title: `Replace the message with “${t.name}”?`, body: "What you wrote here is replaced.", confirmLabel: "Replace" }))) return;
    editor.current?.load(t.body);
    if (!subject.trim()) setSubject(t.subject);
    if (!preheader.trim()) setPreheader(t.preheader);
    if (t.signatureId && signatures.some((s) => s.id === t.signatureId)) setSignatureId(t.signatureId);
  };

  const people = to.length + cc.length + bcc.length;
  const startScheduling = () => {
    const now = Date.now();
    setBounds({ min: localInput(new Date(now + 5 * 60_000)), max: localInput(new Date(now + 30 * 24 * 3600_000 - 60_000)) });
    setScheduling(true);
  };

  return (
    <div className="ec-wrap">
      <EditorForm action={composeAction} className="ec-sheet a-card" aria-label="Compose an email">
        <input type="hidden" name="id" value={draft?.id ?? ""} />
        <div className="ec-head">
          <RecipientField
            name="to"
            label="To"
            contacts={contacts}
            value={to}
            onChange={setTo}
            autoFocus={!draft && !prefillTo.length}
            action={
              <>
                {!showCc ? (
                  <button type="button" className="ec-link" onClick={() => setShowCc(true)}>
                    Cc
                  </button>
                ) : null}
                {!showBcc ? (
                  <button type="button" className="ec-link" onClick={() => setShowBcc(true)}>
                    Bcc
                  </button>
                ) : null}
              </>
            }
          />
          {showCc ? <RecipientField name="cc" label="Cc" contacts={contacts} value={cc} onChange={setCc} /> : <input type="hidden" name="cc" value="[]" />}
          {showBcc ? <RecipientField name="bcc" label="Bcc" contacts={contacts} value={bcc} onChange={setBcc} /> : <input type="hidden" name="bcc" value="[]" />}
          <LineField name="subject" label="Subject" value={subject} onChange={setSubject} maxLength={200} placeholder="What it's about" />
          <LineField
            name="preheader"
            label="Preview"
            value={preheader}
            onChange={setPreheader}
            maxLength={200}
            placeholder="The line inboxes show after the subject (optional)"
          />
        </div>

        <RichEditor name="body" initial={draft?.body ?? []} onChange={onBody} ref={editor} />

        <div className="ec-extras">
          <div className="ec-extra">
            <label htmlFor="ec-sig">Signature</label>
            <select id="ec-sig" className="input" name="signatureId" value={signatureId} onChange={(e) => setSignatureId(e.target.value)}>
              <option value="">No signature</option>
              {signatures.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                  {s.isDefault ? " (default)" : ""}
                </option>
              ))}
            </select>
            {!signatures.length ? (
              <Link className="a-hint" href="/admin/email/signatures">
                Create a signature
              </Link>
            ) : null}
          </div>
          {templates.length ? (
            <div className="ec-extra">
              <label htmlFor="ec-tpl">Start from a template</label>
              <select
                id="ec-tpl"
                className="input"
                value=""
                onChange={(e) => {
                  applyTemplate(e.target.value);
                  e.target.value = "";
                }}
              >
                <option value="">Choose a template…</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <Attachments files={attachments} onRemove={(url) => setAttachments((a) => a.filter((f) => f.url !== url))} onAdd={() => setPicker(true)} />
          <input type="hidden" name="attachments" value={JSON.stringify(attachments)} />
        </div>

        {scheduling ? (
          <ScheduleRow when={when} setWhen={setWhen} min={bounds.min} max={bounds.max} attachments={attachments.length > 0} onCancel={() => setScheduling(false)} />
        ) : null}
        <input type="hidden" name="scheduledFor" value={scheduledFor} />

        <div className="ec-actions">
          <div className="ec-actions-main">
            {scheduling ? (
              <Btn intent="schedule" variant="bp" disabled={!scheduledFor} confirm={`Schedule this email to ${people} ${people === 1 ? "person" : "people"}?`}>
                Schedule email
              </Btn>
            ) : (
              <Btn intent="send" variant="bp" confirm={`Send this email to ${people} ${people === 1 ? "person" : "people"} now?`}>
                Send{people ? ` to ${people}` : ""}
              </Btn>
            )}
            {!scheduling ? (
              <button type="button" className="btn bs a-btn" onClick={startScheduling}>
                Schedule…
              </button>
            ) : null}
            <Btn intent="save" variant="bs">
              Save draft
            </Btn>
          </div>
          {testTo ? (
            <Btn intent="test" variant="bs" title={`Sends a copy to ${testTo}`}>
              Send test to me
            </Btn>
          ) : null}
        </div>
        <p className="a-hint ec-foot">
          Replies go to {replyTo}. Every address counts toward the daily limit; suppressed addresses are left out.
        </p>
      </EditorForm>

      <PreviewPane render={render} watch={watch} subject={subject} />

      <MediaPicker
        open={picker}
        kind="any"
        onClose={() => setPicker(false)}
        onPick={(item) => {
          const filename = decodeURIComponent(item.path.split("/").pop() ?? "file").replace(/^v\d+$/, "file");
          setAttachments((a) => (a.some((f) => f.url === item.url) || a.length >= 10 ? a : [...a, { filename, url: item.url, bytes: 0 }]));
        }}
      />
    </div>
  );
}

function LineField({
  name,
  label,
  value,
  onChange,
  maxLength,
  placeholder,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  maxLength: number;
  placeholder?: string;
}) {
  const error = useFieldError(name);
  const id = `ec-${name}`;
  return (
    <div className="ec-row" data-invalid={error ? "" : undefined}>
      <label className="ec-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="ec-bare"
        name={name}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
      />
      {error ? (
        <p id={`${id}-err`} className="a-err ec-row-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Attachments({ files, onRemove, onAdd }: { files: EmailAttachment[]; onRemove: (url: string) => void; onAdd: () => void }) {
  const error = useFieldError("attachments");
  return (
    <div className="ec-extra ec-files">
      <span className="ec-extra-l" id="ec-files-l">
        Attachments
      </span>
      <ul aria-labelledby="ec-files-l">
        {files.map((f) => (
          <li key={f.url} className="ec-file">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M21 12.5l-8.5 8.5a5 5 0 0 1-7-7L14 5.5a3.5 3.5 0 0 1 5 5L10.5 19a2 2 0 0 1-3-3L15 8.5" />
            </svg>
            <span>{f.filename}</span>
            {f.bytes ? <span className="ec-file-sz">{size(f.bytes)}</span> : null}
            <button type="button" aria-label={`Remove ${f.filename}`} onClick={() => onRemove(f.url)}>
              ×
            </button>
          </li>
        ))}
      </ul>
      {files.length < 10 ? (
        <button type="button" className="btn bs a-btn a-btn-sm" onClick={onAdd}>
          Attach from media library
        </button>
      ) : null}
      {error ? <p className="a-err">{error}</p> : null}
    </div>
  );
}

function ScheduleRow({
  when,
  setWhen,
  min,
  max,
  attachments,
  onCancel,
}: {
  when: string;
  setWhen: (v: string) => void;
  min: string;
  max: string;
  attachments: boolean;
  onCancel: () => void;
}) {
  const error = useFieldError("scheduledFor");
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <div className="ec-sched" role="group" aria-label="Schedule">
      <label id="ec-sched-l" htmlFor="ec-when">
        Send on
      </label>
      <DateTimeInput id="ec-when" value={when} onChange={setWhen} min={min} max={max} timeZone={zone} aria-invalid={error ? true : undefined} />
      <span className="a-hint">Your time ({zone}). Up to 30 days ahead; you can cancel it until it goes out.</span>
      <button type="button" className="ec-link" onClick={onCancel}>
        Send now instead
      </button>
      {attachments ? <p className="a-err">Emails with attachments can&apos;t be scheduled. Remove the attachments or send now.</p> : null}
      {error ? <p className="a-err">{error}</p> : null}
    </div>
  );
}

function Btn({
  intent,
  variant,
  children,
  confirm,
  disabled,
  title,
}: {
  intent: string;
  variant: "bp" | "bs";
  children: React.ReactNode;
  confirm?: string;
  disabled?: boolean;
  title?: string;
}) {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      name="intent"
      value={intent}
      className={`btn ${variant} a-btn`}
      disabled={pending || disabled}
      title={title}
      onClick={confirm ? confirmThenSubmit(confirm) : undefined}
    >
      {children}
    </button>
  );
}
