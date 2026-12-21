"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { FormMessage } from "./auth-card";

type Enrolment = { uri: string; secret: string; backupCodes: string[] };

/** TOTP enrolment: confirm password, add the key to an authenticator, then prove it with a code. */
export function TwoFactorSetup({ next }: { next: string }) {
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    setPending(true);
    setError(null);
    const { data, error } = await authClient.twoFactor.enable({ password });
    setPending(false);
    if (error || !data || !("totpURI" in data)) return setError("Password is incorrect.");
    const secret = new URL(data.totpURI).searchParams.get("secret") ?? "";
    setEnrolment({ uri: data.totpURI, secret, backupCodes: data.backupCodes });
  }

  async function confirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "").replace(/\s/g, "");
    setPending(true);
    setError(null);
    const { error } = await authClient.twoFactor.verifyTotp({ code });
    setPending(false);
    if (error) setError("That code didn't work. Check the time on your phone and try again.");
    else window.location.assign(next);
  }

  if (!enrolment) {
    return (
      <form onSubmit={start} className="flex flex-col gap-5">
        <label className="field">
          Confirm your password
          <input className="input" type="password" name="password" autoComplete="current-password" required minLength={12} />
        </label>
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <button type="submit" className="btn bp" disabled={pending}>
          {pending ? "Please wait…" : "Continue"}
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ol className="m-0 flex flex-col gap-3 pl-5 text-ink2">
        <li>
          Open your authenticator app and add a key. On a phone you can{" "}
          <a href={enrolment.uri}>open it directly</a>.
        </li>
        <li>
          Or type this setup key:{" "}
          <code className="rounded-md bg-bg2 px-2 py-1 font-semibold break-all text-ink">{enrolment.secret}</code>
        </li>
        <li>Save these backup codes somewhere safe. Each works once.</li>
      </ol>
      <ul className="m-0 grid list-none grid-cols-2 gap-2 rounded-r1 bg-bg2 p-4 font-mono text-sm">
        {enrolment.backupCodes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <form onSubmit={confirm} className="flex flex-col gap-5">
        <label className="field">
          6-digit code from the app
          <input className="input" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} />
        </label>
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <button type="submit" className="btn bp" disabled={pending}>
          {pending ? "Checking…" : "Turn on two-factor"}
        </button>
      </form>
    </div>
  );
}
