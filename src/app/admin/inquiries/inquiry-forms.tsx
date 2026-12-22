"use client";

import { confirmThenSubmit } from "@/components/admin/controls/confirm";
import { useId } from "react";
import { EditorForm, useFieldError, useFormPending } from "@/components/admin/form/editor-form";
import { statusLabel } from "@/components/admin/ui";
import { addInquiryNote, archiveInquiry, setInquiryStatus } from "@/modules/inquiries/admin-actions";

const PIPELINE = ["new", "contacted", "proposal"] as const;
const OUTCOMES = ["won", "lost"] as const;

function StatusButton({ value, current }: { value: string; current: string }) {
  const pending = useFormPending();
  const on = value === current;
  return (
    <button
      type="submit"
      name="status"
      value={value}
      className={`btn ${on ? "bp" : "bs"} a-btn a-btn-sm`}
      aria-current={on ? "step" : undefined}
      disabled={pending || on}
    >
      {statusLabel(value)}
    </button>
  );
}

/** Pipeline: new → contacted → proposal → won or lost. Any step can be picked. */
export function StatusControl({ id, status }: { id: string; status: string }) {
  return (
    <EditorForm action={setInquiryStatus} aria-label="Change status">
      <input type="hidden" name="id" value={id} />
      <div className="a-stack" style={{ gap: 10 }}>
        <div className="a-pipe" role="group" aria-label="Pipeline">
          {PIPELINE.map((s) => (
            <StatusButton key={s} value={s} current={status} />
          ))}
        </div>
        <div className="a-pipe" role="group" aria-label="Outcome">
          {OUTCOMES.map((s) => (
            <StatusButton key={s} value={s} current={status} />
          ))}
        </div>
      </div>
    </EditorForm>
  );
}

function ArchiveButton({ archived }: { archived: boolean }) {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      className="btn bs a-btn"
      disabled={pending}
      style={{ width: "100%" }}
      onClick={archived ? undefined : confirmThenSubmit("Archive this inquiry? It is hidden from the inbox but kept, with its notes.")}
    >
      {archived ? "Move back to inbox" : "Archive"}
    </button>
  );
}

export function ArchiveControl({ id, archived }: { id: string; archived: boolean }) {
  return (
    <EditorForm action={archiveInquiry} aria-label={archived ? "Unarchive" : "Archive"}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="archive" value={archived ? "unarchive" : "archive"} />
      <ArchiveButton archived={archived} />
    </EditorForm>
  );
}

function NoteFields() {
  const id = useId();
  const error = useFieldError("body");
  const pending = useFormPending();
  return (
    <div className="a-fields" style={{ padding: 0, gap: 12 }}>
      <div className="field">
        <label htmlFor={id}>Add a note</label>
        <span id={`${id}-hint`} className="a-hint">
          Private. Only people with owner console access see notes.
        </span>
        <textarea
          id={id}
          className="input"
          name="body"
          rows={3}
          maxLength={4000}
          aria-invalid={error ? true : undefined}
          aria-describedby={[`${id}-hint`, error ? `${id}-err` : ""].filter(Boolean).join(" ")}
        />
        {error ? (
          <p id={`${id}-err`} className="a-err">
            {error}
          </p>
        ) : null}
      </div>
      <button type="submit" className="btn bp a-btn" disabled={pending} style={{ alignSelf: "flex-start" }}>
        Add note
      </button>
    </div>
  );
}

export function NoteForm({ id }: { id: string }) {
  return (
    <EditorForm action={addInquiryNote} aria-label="Add a note">
      <input type="hidden" name="id" value={id} />
      <NoteFields />
    </EditorForm>
  );
}
