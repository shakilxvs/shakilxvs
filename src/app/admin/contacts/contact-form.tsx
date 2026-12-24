"use client";

import { useId } from "react";
import { EditorForm, useFieldError, useFormPending } from "@/components/admin/form/editor-form";
import { CheckboxField } from "@/components/admin/form/fields";
import { updateContact } from "@/modules/contacts/admin-actions";
import { CONTACT_TYPES, type ContactType } from "@/modules/contacts/types";

const TYPE_LABEL: Record<ContactType, string> = { general: "General", applicant: "Applicant", client: "Client" };

function Input({ name, label, defaultValue, maxLength, type = "text", hint }: { name: string; label: string; defaultValue: string; maxLength: number; type?: string; hint?: string }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint ? (
        <span id={`${id}-hint`} className="a-hint">
          {hint}
        </span>
      ) : null}
      <input
        id={id}
        className="input"
        name={name}
        type={type}
        defaultValue={defaultValue}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined}
      />
      {error ? (
        <p id={`${id}-err`} className="a-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Fields({ c }: { c: ContactFormValues }) {
  const uid = useId();
  const pending = useFormPending();
  const typeError = useFieldError("type");
  const notesError = useFieldError("notes");
  return (
    <div className="a-fields">
      <div className="a-row2">
        <Input name="name" label="Name" defaultValue={c.name} maxLength={160} />
        <Input name="phone" label="Phone" type="tel" defaultValue={c.phone} maxLength={40} />
      </div>
      <fieldset className="field ct-types">
        <legend>Type</legend>
        <span className="a-hint">
          {c.typeLockedByOwner ? "Set by you, so new activity never changes it." : "Set automatically. Pick one to fix it, and new activity won't change it again."}
        </span>
        <div className="seg" role="radiogroup" aria-label="Type">
          {CONTACT_TYPES.map((t) => (
            <label key={t} className="sg ct-radio">
              <input type="radio" name="type" value={t} defaultChecked={c.type === t} />
              {TYPE_LABEL[t]}
            </label>
          ))}
        </div>
        {typeError ? <p className="a-err">{typeError}</p> : null}
      </fieldset>
      <CheckboxField
        name="klaviyoHold"
        label="Keep out of Klaviyo"
        hint={c.klaviyoHold ? "On: stays in Admin only. Turn it off and save to send this contact to Klaviyo." : "Off: syncs to Klaviyo. Turn it on to keep this contact in Admin only."}
        defaultChecked={c.klaviyoHold}
      />
      <div className="field">
        <label htmlFor={`${uid}-notes`}>Notes</label>
        <span id={`${uid}-notes-hint`} className="a-hint">
          Private. Only you see these.
        </span>
        <textarea id={`${uid}-notes`} className="input" name="notes" rows={4} maxLength={4000} defaultValue={c.notes} aria-describedby={`${uid}-notes-hint`} aria-invalid={notesError ? true : undefined} />
        {notesError ? <p className="a-err">{notesError}</p> : null}
      </div>
      <div>
        <button type="submit" className="btn bp a-btn" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

export type ContactFormValues = { id: string; name: string; phone: string; type: ContactType; notes: string; typeLockedByOwner: boolean; klaviyoHold: boolean };

export function ContactForm({ c }: { c: ContactFormValues }) {
  return (
    <EditorForm action={updateContact} aria-label="Edit contact">
      <input type="hidden" name="id" value={c.id} />
      <Fields c={c} />
    </EditorForm>
  );
}
