"use client";

import { confirmThenSubmit } from "@/components/admin/controls/confirm";
import { EditorForm, useFormPending } from "@/components/admin/form/editor-form";
import {
  cancelScheduledAction,
  defaultSignatureAction,
  deleteDraftAction,
  deleteSignatureAction,
  deleteTemplateAction,
} from "@/modules/email/composer-actions";
import type { ActionState } from "@/modules/admin/state";

function Small({ children, confirm, variant = "bs" }: { children: React.ReactNode; confirm?: string; variant?: "bs" | "bp" }) {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      className={`btn ${variant} a-btn a-btn-sm`}
      disabled={pending}
      onClick={confirm ? confirmThenSubmit(confirm) : undefined}
    >
      {pending ? "Working…" : children}
    </button>
  );
}

function RowForm({ action, id, label, children }: { action: (p: ActionState, fd: FormData) => Promise<ActionState>; id: string; label: string; children: React.ReactNode }) {
  return (
    <EditorForm action={action} aria-label={label} className="ec-rowform">
      <input type="hidden" name="id" value={id} />
      {children}
    </EditorForm>
  );
}

export function DeleteDraftForm({ id }: { id: string }) {
  return (
    <RowForm action={deleteDraftAction} id={id} label="Delete draft">
      <Small confirm="Delete this draft? This can't be undone.">Delete draft</Small>
    </RowForm>
  );
}

export function CancelScheduledForm({ id }: { id: string }) {
  return (
    <RowForm action={cancelScheduledAction} id={id} label="Cancel scheduled email">
      <Small confirm="Cancel this scheduled email? It won't be sent.">Cancel</Small>
    </RowForm>
  );
}

export function DeleteTemplateForm({ id }: { id: string }) {
  return (
    <RowForm action={deleteTemplateAction} id={id} label="Delete template">
      <Small confirm="Delete this template? Drafts already started from it stay as they are.">Delete template</Small>
    </RowForm>
  );
}

export function DeleteSignatureForm({ id }: { id: string }) {
  return (
    <RowForm action={deleteSignatureAction} id={id} label="Delete signature">
      <Small confirm="Delete this signature? Drafts and templates that use it will have no signature.">Delete</Small>
    </RowForm>
  );
}

export function DefaultSignatureForm({ id }: { id: string }) {
  return (
    <RowForm action={defaultSignatureAction} id={id} label="Make default signature">
      <Small>Make default</Small>
    </RowForm>
  );
}
