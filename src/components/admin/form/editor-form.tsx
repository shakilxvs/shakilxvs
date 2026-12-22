"use client";

import { useRouter } from "next/navigation";
import { createContext, useActionState, useContext, useEffect, useRef } from "react";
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
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  "aria-label"?: string;
  /** Told about every result (e.g. to show the tab with the field that has an error). */
  onState?: (state: ActionState) => void;
}) {
  const [state, formAction, pending] = useActionState(action, IDLE);
  const router = useRouter();
  const banner = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status !== "idle") onState?.(state);
    if (state.status === "ok" && state.redirectTo) router.replace(state.redirectTo);
    else if (state.status !== "idle") banner.current?.focus();
    // onState is a callback prop; re-running for a new identity would repeat the effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, router]);

  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <form action={formAction} className={className} aria-label={label} noValidate>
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
}: {
  intent: string;
  children: React.ReactNode;
  variant?: "bp" | "bs";
  confirm?: string;
}) {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      name="intent"
      value={intent}
      className={`btn ${variant} a-btn`}
      disabled={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
