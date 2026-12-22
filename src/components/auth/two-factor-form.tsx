"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { FormMessage } from "./auth-card";

export function TwoFactorForm({ next }: { next: string }) {
  const [backup, setBackup] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "").replace(/\s/g, "");
    setPending(true);
    setError(null);
    const { error } = backup
      ? await authClient.twoFactor.verifyBackupCode({ code })
      : await authClient.twoFactor.verifyTotp({ code });
    setPending(false);
    if (error) setError(error.status === 429 ? "Too many attempts. Wait a minute." : "That code didn't work. Try again.");
    else window.location.assign(next);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <label className="field">
        {backup ? "Backup code" : "6-digit code"}
        <input
          className="input"
          name="code"
          required
          autoComplete="one-time-code"
          inputMode={backup ? "text" : "numeric"}
          pattern={backup ? undefined : "[0-9 ]{6,7}"}
          maxLength={backup ? 32 : 7}
        />
      </label>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? "Checking…" : "Verify"}
      </button>
      <button type="button" className="btn bs" onClick={() => setBackup((b) => !b)}>
        {backup ? "Use the authenticator app" : "Use a backup code"}
      </button>
    </form>
  );
}
