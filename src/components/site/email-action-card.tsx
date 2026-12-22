"use client";

import { useActionState } from "react";
import { INITIAL_FORM_STATE, type FormState } from "@/modules/forms/types";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

/**
 * One button that confirms an email action (subscribe, unsubscribe). A button rather than
 * acting on page load, so mail scanners that open links can't act for the reader.
 */
export function EmailActionCard({
  action,
  token,
  label,
  idle,
  pendingLabel = "One moment…",
}: {
  action: Action;
  token: string;
  label: string;
  idle: string;
  /** Button text while the action runs (Texts → Newsletter). */
  pendingLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL_FORM_STATE);
  if (state.status === "success") {
    return (
      <p role="status" className="lead" style={{ marginTop: 28 }}>
        {state.message}
      </p>
    );
  }
  return (
    <form action={formAction} style={{ marginTop: 28, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 18 }}>
      <input type="hidden" name="t" value={token} />
      <p className="lead">{idle}</p>
      {state.status === "error" ? (
        <p role="alert" style={{ margin: 0, color: "var(--danger)", fontWeight: 600 }}>
          {state.message}
        </p>
      ) : null}
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? pendingLabel : label}
      </button>
    </form>
  );
}
