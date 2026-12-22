"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/auth/auth-card";
import type { ClientJoinState } from "@/modules/portal/join-actions";

export function ClientJoinForm({ action, email }: { action: (prev: ClientJoinState, fd: FormData) => Promise<ClientJoinState>; email: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <label className="field">
        Email
        <input className="input" type="email" value={email} readOnly autoComplete="username" aria-describedby="client-join-hint" />
        <span id="client-join-hint" className="text-[14px]" style={{ color: "var(--ink3)" }}>
          The address the invite was sent to. Next time, sign in with a link sent to it. There is no password to remember.
        </span>
      </label>
      {state.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? "Opening your portal…" : "Accept and open the portal"}
      </button>
    </form>
  );
}
