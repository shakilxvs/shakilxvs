"use client";

import { confirmThenSubmit } from "@/components/admin/controls/confirm";
import { EditorForm, useFieldError, useFormPending } from "@/components/admin/form/editor-form";
import { TextField } from "@/components/admin/form/fields";
import { MarkdownField } from "@/components/admin/form/markdown-field";
import {
  cancelBroadcastAction,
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
      onClick={confirm ? confirmThenSubmit(confirm) : undefined}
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
    <EditorForm className="a-form-col" action={saveBroadcast} aria-label="Broadcast draft">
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
    <EditorForm className="a-form-col" action={suppressManual} aria-label="Suppress an address">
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
