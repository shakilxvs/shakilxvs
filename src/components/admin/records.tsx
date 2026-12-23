"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { bulkRecordsAction, deleteRecordAction, duplicateRecordAction, undoBulkAction, type BulkState } from "@/modules/admin/record-actions";
import type { RecordKind } from "@/modules/admin/records";
import { IDLE, type ActionState } from "@/modules/admin/state";
import { ActionGroup } from "./controls/action-group";
import { confirmDialog, confirmThenSubmit } from "./controls/confirm";

/**
 * A saved record's secondary actions in the shared ActionGroup pattern: whatever the caller passes
 * (Archive, View page…) and Duplicate in one wrapping row, then Delete apart in red. Delete asks
 * first and is never offered while the item is live.
 */
export function RecordActions({ kind, id, status, noun, children }: { kind: RecordKind; id: string; status?: string; noun: string; children?: React.ReactNode }) {
  const [pending, start] = useTransition();
  const copied = useSearchParams().get("copied") === "1";
  const [msg, setMsg] = useState<ActionState>(IDLE);
  // On success the server redirects (to the copy, or back to the list); only refusals come back.
  const run = (fn: () => Promise<ActionState>) =>
    start(async () => {
      const res = await fn();
      if (res) setMsg(res);
    });
  const live = status === "published";
  return (
    <div className="a-actions">
      <ActionGroup
        label={`More for this ${noun}`}
        danger={
          live ? undefined : (
            <button
              type="button"
              className="btn bs a-btn a-btn-sm a-danger"
              disabled={pending}
              onClick={async () => {
                if (await confirmDialog({ title: `Delete this ${noun} for good?`, body: "This can't be undone. Archive keeps it out of sight instead.", confirmLabel: "Delete", tone: "danger" }))
                  run(() => deleteRecordAction(kind, id));
              }}
            >
              <TrashIcon />
              Delete permanently
            </button>
          )
        }
        note={live ? "To delete, unpublish or archive it first." : undefined}
      >
        {children}
        <button type="button" className="btn bs a-btn a-btn-sm" disabled={pending} onClick={() => run(() => duplicateRecordAction(kind, id))}>
          Duplicate
        </button>
      </ActionGroup>
      {copied && msg.status === "idle" ? (
        <p className="a-banner" role="status" data-tone="ok">
          This is a copy, saved as a draft. Rename it, then publish when ready.
        </p>
      ) : null}
      {msg.status !== "idle" ? (
        <p className="a-banner" role={msg.status === "error" ? "alert" : "status"} data-tone={msg.status === "ok" ? "ok" : "error"}>
          {msg.message}
        </p>
      ) : null}
    </div>
  );
}

export function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
    </svg>
  );
}

/**
 * Bulk bar for a list table. Rows carry `<RowCheck kind id …>`, the header `<AllCheck kind />`; they join
 * this form through the `form` attribute (the table keeps its own reorder forms). Ticking a row shows
 * the actions. Status changes offer Undo; delete asks first.
 */
export function BulkList({
  kind,
  noun,
  nouns,
  actions = ["unpublish", "archive", "restore", "delete"],
}: {
  kind: RecordKind;
  noun: string;
  nouns: string;
  actions?: ("unpublish" | "archive" | "restore" | "delete")[];
}) {
  const [undoMsg, setUndoMsg] = useState<ActionState>(IDLE);
  const [undoing, startUndo] = useTransition();
  const [picked, setPicked] = useState(0);
  const router = useRouter();
  const formId = bulkFormId(kind);
  const [state, formAction, pending] = useActionState<BulkState, FormData>(async (prev, fd) => {
    const res = await bulkRecordsAction(prev, fd);
    setUndoMsg(IDLE);
    if (res.status === "ok") {
      document.querySelectorAll<HTMLInputElement>(`input[type=checkbox][form="${formId}"]`).forEach((c) => (c.checked = false));
      setPicked(0);
      router.refresh();
    }
    return res;
  }, IDLE);

  useEffect(() => {
    const recount = () => {
      const rows = document.querySelectorAll<HTMLInputElement>(`input[name=ids][form="${formId}"]`);
      const n = [...rows].filter((c) => c.checked).length;
      setPicked(n);
      // The header box shows all, none, or some (a dash) of the rows.
      const all = document.querySelector<HTMLInputElement>(`input[data-all-check][form="${formId}"]`);
      if (all) {
        all.checked = n > 0 && n === rows.length;
        all.indeterminate = n > 0 && n < rows.length;
      }
    };
    document.addEventListener("change", recount);
    return () => document.removeEventListener("change", recount);
  }, [formId]);


  const label = { unpublish: "Unpublish", archive: "Archive", restore: "Restore", delete: "Delete" } as const;
  return (
    <form id={formId} action={formAction} aria-label={`Bulk actions for ${nouns}`}>
      <input type="hidden" name="kind" value={kind} />
      <div aria-live="polite">
        {undoMsg.status !== "idle" ? (
          <p className="a-banner" data-tone={undoMsg.status === "ok" ? "ok" : "error"} style={{ margin: "0 0 12px" }}>
            {undoMsg.message}
          </p>
        ) : state.status !== "idle" ? (
          <p
            className="a-banner"
            role={state.status === "error" ? "alert" : "status"}
            data-tone={state.status === "ok" ? "ok" : "error"}
            style={{ margin: "0 0 12px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}
          >
            <span>{state.message}</span>
            {state.status === "ok" && state.undo ? (
              <button
                type="button"
                className="btn bs a-btn"
                disabled={undoing}
                onClick={() =>
                  startUndo(async () => {
                    setUndoMsg(await undoBulkAction(state.undo!));
                    router.refresh();
                  })
                }
              >
                Undo
              </button>
            ) : null}
          </p>
        ) : null}
      </div>
      {picked ? (
        <div className="a-bulk-bar" role="toolbar" aria-label="Bulk actions" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", margin: "0 0 12px" }}>
          <strong>{picked === 1 ? `1 ${noun} selected` : `${picked} ${nouns} selected`}</strong>
          {actions.map((a) => (
            <button
              key={a}
              type="submit"
              name="intent"
              value={a}
              className={`btn bs a-btn a-btn-sm${a === "delete" ? " a-danger" : ""}`}
              disabled={pending}
              onClick={a === "delete" ? confirmThenSubmit({ title: `Delete ${picked === 1 ? `this ${noun}` : `these ${picked} ${nouns}`} for good?`, body: "This can't be undone.", confirmLabel: "Delete", tone: "danger" }) : undefined}
            >
              {label[a]}
            </button>
          ))}
        </div>
      ) : null}
    </form>
  );
}

const bulkFormId = (kind: string) => `bulk-${kind}`;

/** Row checkbox for a BulkList. */
export function RowCheck({ kind, id, label }: { kind: RecordKind; id: string; label: string }) {
  return <input type="checkbox" name="ids" value={id} form={bulkFormId(kind)} aria-label={`Select ${label}`} />;
}

/** Header checkbox: ticks every row of the list. */
export function AllCheck({ kind }: { kind: RecordKind }) {
  return (
    <input
      type="checkbox"
      aria-label="Select all"
      data-all-check=""
      form={bulkFormId(kind)}
      onChange={(e) => {
        const on = e.currentTarget.checked;
        document.querySelectorAll<HTMLInputElement>(`input[name=ids][form="${bulkFormId(kind)}"]`).forEach((c) => (c.checked = on));
      }}
    />
  );
}

/**
 * A card with one destructive action for modules outside the shared lifecycle (logos, forms,
 * clients…). The server action redirects on success; a refusal comes back and is shown here.
 * With `blocked`, the button is replaced by the reason (e.g. "Hide it first").
 */
export function DangerZone({
  action,
  confirm,
  label = "Delete permanently",
  blocked,
  hint,
}: {
  action: () => Promise<ActionState | void>;
  confirm: string;
  label?: string;
  blocked?: string | null;
  hint?: string;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(IDLE);
  return (
    // As wide as what it sits under (a main column, or a full-width builder), like every other card.
    <section className="a-card a-danger-card" aria-label="Delete" style={{ marginTop: 16 }}>
      <div className="a-card-h">
        <h2>Delete</h2>
      </div>
      <div className="a-fields" style={{ gap: 10 }}>
        {hint ? (
          <p className="a-hint" style={{ margin: 0 }}>
            {hint}
          </p>
        ) : null}
        {blocked ? (
          <p className="a-hint" style={{ margin: 0 }}>
            {blocked}
          </p>
        ) : (
          <div>
            <button
              type="button"
              className="btn bs a-btn a-btn-sm a-danger"
              disabled={pending}
              onClick={async () => {
                if (!(await confirmDialog(confirm))) return;
                start(async () => {
                  const res = await action();
                  if (res) setMsg(res);
                });
              }}
            >
              <TrashIcon />
              {label}
            </button>
          </div>
        )}
        {msg.status !== "idle" ? (
          <p className="a-banner" role={msg.status === "error" ? "alert" : "status"} data-tone={msg.status === "ok" ? "ok" : "error"} style={{ margin: 0 }}>
            {msg.message}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** One button that runs a bound server action and refreshes (e.g. Restore). Shows the result. */
export function InlineAction({ action, label, confirm }: { action: () => Promise<ActionState | void>; label: string; confirm?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(IDLE);
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div>
        <button
          type="button"
          className="btn bs a-btn a-btn-sm"
          disabled={pending}
          onClick={async () => {
            if (confirm && !(await confirmDialog(confirm))) return;
            start(async () => {
              const res = await action();
              if (res) setMsg(res);
              router.refresh();
            });
          }}
        >
          {label}
        </button>
      </div>
      {msg.status !== "idle" ? (
        <p className="a-banner" role={msg.status === "error" ? "alert" : "status"} data-tone={msg.status === "ok" ? "ok" : "error"} style={{ margin: 0 }}>
          {msg.message}
        </p>
      ) : null}
    </div>
  );
}
