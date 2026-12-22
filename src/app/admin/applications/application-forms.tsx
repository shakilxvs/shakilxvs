"use client";

import { confirmThenSubmit } from "@/components/admin/controls/confirm";
import { useId } from "react";
import { EditorForm, useFieldError, useFormPending } from "@/components/admin/form/editor-form";
import { CheckboxField, SelectField, TextArea, TextField } from "@/components/admin/form/fields";
import type { ApplicationStage } from "@/lib/db/schema";
import {
  addApplicationNote,
  archiveApplication,
  moveApplication,
  rateApplication,
  sendInterviewInvite,
  sendOffer,
} from "@/modules/recruitment/applications-actions";
import { cancelTeamInvite, sendTeamInvite } from "@/modules/people/team-actions";
import { canMove, CLOSED_STAGES, nextStage, OPEN_STAGES, previousStage, STAGE_LABELS } from "@/modules/recruitment/stages";

function StageButton({ to, from, previous, label }: { to: ApplicationStage; from: ApplicationStage; previous: ApplicationStage | null; label?: string }) {
  const pending = useFormPending();
  const on = to === from;
  const allowed = on || canMove(from, to, previous).ok;
  return (
    <button
      type="submit"
      name="to"
      value={to}
      className={`btn ${on ? "bp" : "bs"} a-btn a-btn-sm`}
      aria-current={on ? "step" : undefined}
      disabled={pending || on || !allowed}
      onClick={
        to === "rejected" || to === "withdrawn"
          ? confirmThenSubmit({ title: `Mark as ${STAGE_LABELS[to].toLowerCase()}?`, body: "You can restore it later.", confirmLabel: STAGE_LABELS[to] })
          : undefined
      }
    >
      {label ?? STAGE_LABELS[to]}
    </button>
  );
}

/**
 * Pipeline control: any open stage, Hired from Offer, Rejected or Withdrawn from anywhere open,
 * and Restore back to the stage it was closed from. Status emails are opt-in per move.
 */
export function StageControl({ id, stage, previous }: { id: string; stage: ApplicationStage; previous: ApplicationStage | null }) {
  const closed = (CLOSED_STAGES as readonly string[]).includes(stage);
  const restoreTo = previous ?? "applied";
  return (
    <EditorForm action={moveApplication} aria-label="Change stage">
      <input type="hidden" name="id" value={id} />
      <div className="a-stack" style={{ gap: 12 }}>
        {closed ? (
          <div className="a-pipe" role="group" aria-label="Restore">
            <StageButton to={restoreTo} from={stage} previous={previous} label={`Restore to ${STAGE_LABELS[restoreTo]}`} />
          </div>
        ) : stage === "hired" ? (
          <p className="a-hint" style={{ margin: 0 }}>
            Hired is final. Send the team invite below.
          </p>
        ) : (
          <>
            <div className="a-pipe" role="group" aria-label="Pipeline">
              {OPEN_STAGES.map((s) => (
                <StageButton key={s} to={s} from={stage} previous={previous} />
              ))}
            </div>
            <div className="a-pipe" role="group" aria-label="Outcome">
              <StageButton to="hired" from={stage} previous={previous} />
              <StageButton to="rejected" from={stage} previous={previous} />
              <StageButton to="withdrawn" from={stage} previous={previous} />
            </div>
          </>
        )}
        {stage !== "hired" ? (
          <>
            <CheckboxField
              name="notify"
              label="Email the applicant"
              hint="For Initial screening (we're reviewing), Shortlisted and Rejected. Other stages have their own emails below."
            />
            <TextArea name="note" label="Note in the email (optional)" rows={2} maxLength={600} />
          </>
        ) : null}
      </div>
    </EditorForm>
  );
}

function MoveButton({ to, label, children }: { to: ApplicationStage; label: string; children: React.ReactNode }) {
  const pending = useFormPending();
  return (
    <button type="submit" name="to" value={to} className="btn bs a-btn" disabled={pending} aria-label={label}>
      {children}
    </button>
  );
}

/** Back / forward buttons on a board card. */
export function TileMove({ id, name, stage }: { id: string; name: string; stage: ApplicationStage }) {
  const prev = previousStage(stage);
  const next = nextStage(stage);
  if (!prev && !next) return null;
  return (
    <EditorForm action={moveApplication} aria-label={`Move ${name}`}>
      <input type="hidden" name="id" value={id} />
      <div className="a-tile-move">
        {prev ? (
          <MoveButton to={prev} label={`Move ${name} back to ${STAGE_LABELS[prev]}`}>
            ← {STAGE_LABELS[prev]}
          </MoveButton>
        ) : null}
        {next ? (
          <MoveButton to={next} label={`Move ${name} to ${STAGE_LABELS[next]}`}>
            {STAGE_LABELS[next]} →
          </MoveButton>
        ) : null}
      </div>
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
          Private. The applicant never sees notes.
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
    <EditorForm action={addApplicationNote} aria-label="Add a note">
      <input type="hidden" name="id" value={id} />
      <NoteFields />
    </EditorForm>
  );
}

function RateButtons({ rating }: { rating: number | null }) {
  const pending = useFormPending();
  return (
    <div className="a-rate" role="group" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="submit"
          name="rating"
          value={rating === n ? "" : String(n)}
          className={`btn ${rating !== null && n <= rating ? "bp" : "bs"} a-btn a-btn-sm`}
          aria-pressed={rating === n}
          aria-label={rating === n ? `Clear rating (now ${n} of 5)` : `Rate ${n} of 5`}
          disabled={pending}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

export function RatingForm({ id, rating }: { id: string; rating: number | null }) {
  return (
    <EditorForm action={rateApplication} aria-label="Rate">
      <input type="hidden" name="id" value={id} />
      <RateButtons rating={rating} />
    </EditorForm>
  );
}

function Submit({ children }: { children: React.ReactNode }) {
  const pending = useFormPending();
  return (
    <button type="submit" className="btn bp a-btn" disabled={pending} style={{ alignSelf: "flex-start" }}>
      {children}
    </button>
  );
}

export function InterviewForm({ id }: { id: string }) {
  return (
    <EditorForm action={sendInterviewInvite} aria-label="Interview invite">
      <input type="hidden" name="id" value={id} />
      <div className="a-fields" style={{ padding: 0 }}>
        <TextField name="when" label="When" hint="Date, time and time zone, as the applicant should read it." required />
        <TextField name="durationMinutes" label="Minutes" type="number" min={5} max={480} step={5} defaultValue="45" required />
        <SelectField
          name="format"
          label="Format"
          defaultValue="video"
          options={[
            { value: "video", label: "Video call" },
            { value: "phone", label: "Phone" },
            { value: "in-person", label: "In person" },
          ]}
        />
        <TextField name="where" label="Where" hint="Call link, phone number or address." />
        <TextField name="interviewer" label="With" hint="Who they'll meet." />
        <TextField name="confirmUrl" label="Confirm link" hint="Optional https:// or mailto: link. Default: a reply to our email." />
        <Submit>Send interview invite</Submit>
      </div>
    </EditorForm>
  );
}

export function OfferForm({ id }: { id: string }) {
  return (
    <EditorForm action={sendOffer} aria-label="Offer">
      <input type="hidden" name="id" value={id} />
      <div className="a-fields" style={{ padding: 0 }}>
        <TextField name="url" label="Offer letter link" hint="https:// link to the full letter (e.g. a shared document)." required />
        <TextField name="respondBy" label="Reply by" required />
        <TextField name="startDate" label="Start date" />
        <TextField name="engagement" label="Engagement" hint="E.g. full-time, contract." />
        <TextField name="compensation" label="Compensation" hint="Shown in the email. Kept out of the audit log." />
        <Submit>Send offer</Submit>
      </div>
    </EditorForm>
  );
}

function ArchiveButton() {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      className="btn bs a-btn"
      disabled={pending}
      style={{ width: "100%" }}
      onClick={confirmThenSubmit("Archive this application? It leaves the lists but is kept, with its timeline.")}
    >
      Archive
    </button>
  );
}

export function ArchiveForm({ id }: { id: string }) {
  return (
    <EditorForm action={archiveApplication} aria-label="Archive">
      <input type="hidden" name="id" value={id} />
      <ArchiveButton />
    </EditorForm>
  );
}

export function TeamInviteForm({ id, role, resend }: { id: string; role: string; resend: boolean }) {
  return (
    <EditorForm action={sendTeamInvite} aria-label="Team invite">
      <input type="hidden" name="id" value={id} />
      <div className="a-fields" style={{ padding: 0 }}>
        <TextField name="role" label="Role on the team" defaultValue={role} hint="Shown in the invite and copied to their profile." />
        <Submit>{resend ? "Send a new invite" : "Send team invite"}</Submit>
      </div>
    </EditorForm>
  );
}

function RevokeButton() {
  const pending = useFormPending();
  return (
    <button type="submit" className="btn bs a-btn a-btn-sm" disabled={pending}>
      Revoke
    </button>
  );
}

export function RevokeInviteForm({ inviteId }: { inviteId: string }) {
  return (
    <EditorForm action={cancelTeamInvite} aria-label="Revoke invite">
      <input type="hidden" name="inviteId" value={inviteId} />
      <RevokeButton />
    </EditorForm>
  );
}
