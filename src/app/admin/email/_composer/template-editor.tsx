"use client";

import { useCallback, useMemo, useState } from "react";
import { EditorForm, useFieldError, useFormPending } from "@/components/admin/form/editor-form";
import { previewCompose, saveTemplateAction } from "@/modules/email/composer-actions";
import type { Block } from "@/modules/email/rich";
import type { SignatureOption } from "./composer";
import { RichEditor } from "./editor";
import { PreviewPane } from "./preview";

export type TemplateValues = { id: string; name: string; subject: string; preheader: string; body: Block[]; signatureId: string };

/** A saved template: the same writing page and blocks as the composer, ready to start an email from. */
export function TemplateEditor({ initial, signatures }: { initial: TemplateValues; signatures: SignatureOption[] }) {
  const [name, setName] = useState(initial.name);
  const [subject, setSubject] = useState(initial.subject);
  const [preheader, setPreheader] = useState(initial.preheader);
  const [signatureId, setSignatureId] = useState(initial.signatureId);
  const [body, setBody] = useState(() => JSON.stringify(initial.body));
  const onBody = useCallback((b: Block[]) => setBody(JSON.stringify(b)), []);
  const render = useCallback(
    (scheme: "light" | "dark", device: "desktop" | "mobile") => previewCompose({ subject, preheader, body, signatureId, scheme, device }),
    [subject, preheader, body, signatureId],
  );
  const watch = useMemo(() => JSON.stringify([subject, preheader, body, signatureId]), [subject, preheader, body, signatureId]);

  return (
    <div className="ec-wrap">
      <EditorForm action={saveTemplateAction} className="ec-sheet a-card" aria-label="Template">
        <input type="hidden" name="id" value={initial.id} />
        <div className="ec-head">
          <Line name="name" label="Name" value={name} onChange={setName} max={80} placeholder="Only you see it, e.g. Project kickoff" />
          <Line name="subject" label="Subject" value={subject} onChange={setSubject} max={200} placeholder="Subject the email starts with" />
          <Line name="preheader" label="Preview" value={preheader} onChange={setPreheader} max={200} placeholder="The line inboxes show after the subject (optional)" />
        </div>
        <RichEditor name="body" initial={initial.body} onChange={onBody} placeholder="Write the message this template starts with…" />
        <div className="ec-extras">
          <div className="ec-extra">
            <label htmlFor="tpl-sig">Signature</label>
            <select id="tpl-sig" className="input" name="signatureId" value={signatureId} onChange={(e) => setSignatureId(e.target.value)}>
              <option value="">The default (or none)</option>
              {signatures.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="ec-actions">
          <Save />
          {initial.id ? (
            <a className="btn bs a-btn" href={`/admin/email/compose?template=${initial.id}`}>
              Write an email from it
            </a>
          ) : null}
        </div>
      </EditorForm>
      <PreviewPane render={render} watch={watch} subject={subject} />
    </div>
  );
}

function Save() {
  const pending = useFormPending();
  return (
    <button type="submit" className="btn bp a-btn" disabled={pending}>
      {pending ? "Saving…" : "Save template"}
    </button>
  );
}

function Line({ name, label, value, onChange, max, placeholder }: { name: string; label: string; value: string; onChange: (v: string) => void; max: number; placeholder?: string }) {
  const error = useFieldError(name);
  const id = `tpl-${name}`;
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
        maxLength={max}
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
