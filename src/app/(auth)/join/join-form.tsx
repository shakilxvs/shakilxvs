"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/auth/auth-card";
import type { JoinState } from "@/modules/people/join-actions";

export function JoinForm({ action, name, email }: { action: (prev: JoinState, fd: FormData) => Promise<JoinState>; name: string; email: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const bad = (f: JoinState["field"]) => (state.field === f ? true : undefined);
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <label className="field">
        Email
        <input className="input" type="email" value={email} readOnly autoComplete="username" aria-describedby="join-email-hint" />
        <span id="join-email-hint" className="text-[14px]" style={{ color: "var(--ink3)" }}>
          The address the invite was sent to. You sign in with it.
        </span>
      </label>
      <label className="field">
        Your name
        <input className="input" name="name" defaultValue={name} autoComplete="name" required maxLength={120} aria-invalid={bad("name")} />
      </label>
      <label className="field">
        Password
        <input className="input" type="password" name="password" autoComplete="new-password" required minLength={12} maxLength={128} aria-invalid={bad("password")} />
      </label>
      <label className="field">
        Type it again
        <input className="input" type="password" name="confirm" autoComplete="new-password" required minLength={12} maxLength={128} aria-invalid={bad("confirm")} />
      </label>
      {state.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? "Setting up…" : "Join the team"}
      </button>
    </form>
  );
}
