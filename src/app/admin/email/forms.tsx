"use client";

import { useEffect, useRef, useState } from "react";
import { EditorForm, useFieldError, useFormPending } from "@/components/admin/form/editor-form";
import { TextField } from "@/components/admin/form/fields";
import { MarkdownField } from "@/components/admin/form/markdown-field";
import {
  cancelBroadcastAction,
  composeSend,
  drainQueueNow,
  saveBroadcast,
  sendBroadcast,
  sendTestEmail,
  suppressManual,
  unsuppress,
} from "@/modules/email/admin-actions";

function Submit({ children, variant = "bp", confirm, label }: { children: React.ReactNode; variant?: "bp" | "bs"; confirm?: string; label?: string }) {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      className={`btn ${variant} a-btn`}
      disabled={pending}
      aria-label={label}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? "Working…" : children}
    </button>
  );
}

export function DrainForm({ queued, room }: { queued: number; room: number }) {
  return (
    <EditorForm action={drainQueueNow} aria-label="Send queued email now">
      {queued && !room ? <p className="a-hint">Today&apos;s limit is used up. The queue goes out with the next run.</p> : null}
      {queued && room ? (
        <Submit variant="bs" confirm={`Send up to ${Math.min(queued, room)} queued email(s) now? The daily limit still applies.`}>
          Send queued now
        </Submit>
      ) : null}
    </EditorForm>
  );
}

export function TestSendForm({ template, to }: { template: string; to: string | null }) {
  if (!to) return <p className="a-hint">Tests go only to addresses on ADMIN_EMAILS, and yours isn&apos;t on it.</p>;
  return (
    <EditorForm action={sendTestEmail} aria-label="Send a test email">
      <input type="hidden" name="template" value={template} />
      <Submit>Send test to me</Submit>
      <p className="a-hint" style={{ margin: "8px 0 0" }}>
        Goes to {to} with the sample content. It counts toward today&apos;s limit.
      </p>
    </EditorForm>
  );
}

// ---------------------------------------------------------------- compose

export type ComposeOptions = Record<string, { label: string; options: { id: string; label: string; sub: string }[] }>;

function RecipientPicker({ options }: { options: ComposeOptions }) {
  const kinds = Object.keys(options);
  const [kind, setKind] = useState(kinds[0] ?? "");
  const select = useRef<HTMLSelectElement>(null);
  // React resets the form after a successful send; follow it so the two selects stay in step.
  useEffect(() => {
    const form = select.current?.form;
    if (!form) return;
    const onReset = () => setKind(kinds[0] ?? "");
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [kinds]);
  const kindErr = useFieldError("kind");
  const idErr = useFieldError("recipientId");
  const list = options[kind]?.options ?? [];
  return (
    <div className="p-row" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr)", gap: 16 }}>
      <div className="field">
        <label htmlFor="compose-kind">Send to</label>
        <select ref={select} id="compose-kind" className="input" name="kind" value={kind} onChange={(e) => setKind(e.target.value)} aria-invalid={kindErr ? true : undefined}>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {options[k]!.label}
            </option>
          ))}
        </select>
        {kindErr ? <p className="a-err">{kindErr}</p> : null}
      </div>
      <div className="field">
        <label htmlFor="compose-recipient">Recipient</label>
        <select key={kind} id="compose-recipient" className="input" name="recipientId" defaultValue="" aria-invalid={idErr ? true : undefined} aria-describedby={idErr ? "compose-recipient-err" : undefined}>
          <option value="" disabled>
            {list.length ? "Choose…" : "No records with an email address"}
          </option>
          {list.map((o) => (
            <option key={o.id} value={o.id}>
              {o.sub ? `${o.label} · ${o.sub}` : o.label}
            </option>
          ))}
        </select>
        {idErr ? (
          <p id="compose-recipient-err" className="a-err">
            {idErr}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function ComposeForm({ options, replyTo }: { options: ComposeOptions; replyTo: string }) {
  return (
    <EditorForm action={composeSend} aria-label="Compose an email">
      <RecipientPicker options={options} />
      <TextField name="subject" label="Subject" required maxLength={150} />
      <MarkdownField name="body" label="Message" maxLength={10000} hint="Markdown: **bold**, *italic*, [link](https://…), - lists, ## headings. Blank line between paragraphs." />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr)", gap: 16 }}>
        <TextField name="ctaLabel" label="Button text (optional)" maxLength={60} />
        <TextField name="ctaUrl" label="Button link" type="url" maxLength={500} placeholder="https://" />
      </div>
      <p className="a-hint">Sent with the announcement layout. Replies go to {replyTo}. Logged in Activity and the audit log.</p>
      <Submit confirm="Send this email now?">Send email</Submit>
    </EditorForm>
  );
}

// ---------------------------------------------------------------- broadcasts

export type AudienceOption = { key: string; label: string; hint: string; count: number };

function Audiences({ options, selected }: { options: AudienceOption[]; selected: string[] }) {
  const err = useFieldError("audiences");
  return (
    <fieldset className="e-aud" aria-describedby={err ? "aud-err" : undefined}>
      <legend>Audiences</legend>
      {options.map((o) => (
        <label key={o.key} className="a-check">
          <input type="checkbox" name="audiences" value={o.key} defaultChecked={selected.includes(o.key)} />
          <span>
            {o.label} <span className="a-hint">({o.count} opted in)</span>
            <span className="a-hint" style={{ display: "block" }}>
              {o.hint}
            </span>
          </span>
        </label>
      ))}
      {err ? (
        <p id="aud-err" className="a-err">
          {err}
        </p>
      ) : null}
    </fieldset>
  );
}

export type BroadcastDraft = {
  id?: string;
  subject: string;
  preview: string;
  bodyMarkdown: string;
  ctaLabel: string;
  ctaUrl: string;
  audiences: string[];
};

export function BroadcastForm({ draft, audiences }: { draft: BroadcastDraft; audiences: AudienceOption[] }) {
  return (
    <EditorForm action={saveBroadcast} aria-label="Broadcast draft">
      <input type="hidden" name="id" value={draft.id ?? ""} />
      <TextField name="subject" label="Subject" required maxLength={150} defaultValue={draft.subject} />
      <TextField name="preview" label="Preview text (optional)" hint="Shown after the subject in most inboxes." maxLength={200} defaultValue={draft.preview} />
      <MarkdownField name="bodyMarkdown" label="Message" maxLength={20000} defaultValue={draft.bodyMarkdown} />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr)", gap: 16 }}>
        <TextField name="ctaLabel" label="Button text (optional)" maxLength={60} defaultValue={draft.ctaLabel} />
        <TextField name="ctaUrl" label="Button link" type="url" maxLength={500} placeholder="https://" defaultValue={draft.ctaUrl} />
      </div>
      <Audiences options={audiences} selected={draft.audiences} />
      <Submit>{draft.id ? "Save draft" : "Create draft"}</Submit>
    </EditorForm>
  );
}

export function SendBroadcastForm({ id, total }: { id: string; total: number }) {
  return (
    <EditorForm action={sendBroadcast} aria-label="Send broadcast">
      <input type="hidden" name="id" value={id} />
      <Submit confirm={`Queue this broadcast for ${total} opted-in recipient(s)? It can't be edited afterwards.`}>Send broadcast</Submit>
    </EditorForm>
  );
}

export function CancelBroadcastForm({ id }: { id: string }) {
  return (
    <EditorForm action={cancelBroadcastAction} aria-label="Cancel broadcast">
      <input type="hidden" name="id" value={id} />
      <Submit variant="bs" confirm="Cancel this broadcast? Emails still in the queue are removed; ones already sent stay sent.">
        Cancel unsent
      </Submit>
    </EditorForm>
  );
}

// ---------------------------------------------------------------- suppressions

export function SuppressForm() {
  return (
    <EditorForm action={suppressManual} aria-label="Suppress an address">
      <TextField name="email" label="Email address" type="email" required maxLength={200} />
      <TextField name="note" label="Note (optional)" maxLength={200} hint="Why, for the log. The address itself is stored only as a hash." />
      <Submit>Suppress</Submit>
    </EditorForm>
  );
}

export function UnsuppressForm({ id, hint }: { id: string; hint: string }) {
  return (
    <EditorForm action={unsuppress} aria-label={`Remove suppression for ${hint}`}>
      <input type="hidden" name="id" value={id} />
      <Submit variant="bs" confirm={`Let ${hint} receive email again?`} label={`Unsuppress ${hint}`}>
        Unsuppress
      </Submit>
    </EditorForm>
  );
}
