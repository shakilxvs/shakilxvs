"use client";

import { confirmThenSubmit } from "../controls/confirm";
import { usePathname, useRouter } from "next/navigation";
import { setFlash, useFlash } from "../cms/flash";
import { createContext, useActionState, useContext, useEffect, useRef, useState } from "react";
import { IDLE, type ActionState } from "@/modules/admin/state";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

const Errors = createContext<Record<string, string>>({});
const Pending = createContext(false);

export const useFieldError = (name: string) => useContext(Errors)[name];
export const useFormPending = () => useContext(Pending);

/**
 * Admin editor form: posts to a server action, shows the result in a live region, marks
 * fields with their errors, and follows `redirectTo` (e.g. after creating a row).
 */
export function EditorForm({
  action,
  children,
  className,
  "aria-label": label,
  onState,
  id,
  onPending,
  initialState,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  "aria-label"?: string;
  /** Told about every result (e.g. to show the tab with the field that has an error). */
  onState?: (state: ActionState) => void;
  /** Lets submit buttons outside the form (form={id}) post it. */
  id?: string;
  /** Told when a save starts and ends, for buttons outside the form. */
  onPending?: (pending: boolean) => void;
  /** The result to show on mount: a form remounted by its own save keeps that save's message. */
  initialState?: ActionState;
}) {
  // Editors are keyed by their saved time, so the refresh after a save mounts a fresh copy:
  // the result is kept under this page + form and shown again by that copy.
  // Not the full label: a save that renames the record changes "Edit <name>", and the
  // refreshed copy must still find the message ("Saved.") under the same key.
  const flashKey = `${usePathname()}#${id ?? (label?.startsWith("Edit ") ? "Edit" : label) ?? "form"}`;
  const [kept] = useFlash<{ state: ActionState; at: number }>(flashKey);
  // Only right after the save: a page opened again later starts clean.
  const [flash] = useState(() => (kept && Date.now() - kept.at < 15_000 ? kept.state : null));
  const [state, formAction, pending] = useActionState(action, flash ?? initialState ?? IDLE);
  const router = useRouter();
  const banner = useRef<HTMLDivElement>(null);
  const shown = useRef<ActionState | null>(flash);

  useEffect(() => {
    if (state.status !== "idle") onState?.(state);
    if (state.status === "ok" && state.redirectTo) router.replace(state.redirectTo);
    else if (state.status !== "idle") banner.current?.focus();
    // A new result (not the one carried over): refresh so the page shows the saved state
    // (status, buttons, lists), even when nothing public changed.
    if (state.status === "ok" && !state.redirectTo && state !== shown.current) {
      shown.current = state;
      setFlash(flashKey, { state, at: Date.now() });
      router.refresh();
    }
    // onState is a callback prop; re-running for a new identity would repeat the effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, router]);

  useEffect(() => {
    onPending?.(pending);
    // A callback prop: only a change in pending should call it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <form id={id} action={formAction} className={className} aria-label={label} noValidate>
      <div ref={banner} tabIndex={-1} role={state.status === "error" ? "alert" : "status"} style={{ outline: "none" }}>
        {state.status !== "idle" ? (
          <p className="a-banner" data-tone={state.status === "ok" ? "ok" : "error"} style={{ margin: "0 0 16px" }}>
            {state.message}
          </p>
        ) : null}
      </div>
      <Errors.Provider value={errors}>
        <Pending.Provider value={pending}>{children}</Pending.Provider>
      </Errors.Provider>
    </form>
  );
}

/** Submit button carrying an `intent` (save, publish, unpublish, archive...). */
export function SubmitButton({
  intent,
  children,
  variant = "bp",
  confirm,
  form,
  busy = false,
  size = "md",
}: {
  intent: string;
  children: React.ReactNode;
  variant?: "bp" | "bs" | "danger" | "ghost";
  /** Ask first (a styled dialog); the button's verb becomes the dialog's button. */
  confirm?: string;
  size?: "sm" | "md";
  /** The form's id, for a button placed outside it. */
  form?: string;
  /** Saving, for a button outside the form (inside, the form tells it). */
  busy?: boolean;
}) {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      form={form}
      name="intent"
      value={intent}
      className={`btn a-btn${size === "sm" ? " a-btn-sm" : ""} ${variant === "danger" ? "bs a-danger" : variant === "ghost" ? "a-btn-ghost" : variant}`}
      disabled={pending || busy}
      onClick={confirm ? confirmThenSubmit(confirm) : undefined}
    >
      {children}
    </button>
  );
}
