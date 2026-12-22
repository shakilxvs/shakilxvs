"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { FormMessage } from "./auth-card";
import { BackupCodes } from "./backup-codes";
import { CopyButton } from "./copy-button";
import { QrCode } from "./qr-code";

type Enrolment = { uri: string; secret: string; backupCodes: string[] };

/** The setup key in groups of four, the way authenticator apps print it. */
export const groupKey = (key: string) => key.replace(/(.{4})(?=.)/g, "$1 ");

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 gap-y-3">
      <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent">
        {n}
      </span>
      <h2 className="m-0 self-center font-sans text-[16px] leading-snug font-semibold">{title}</h2>
      <div className="col-start-2 flex min-w-0 flex-col gap-3">{children}</div>
    </li>
  );
}

/** TOTP enrolment: confirm password, scan the QR (or type the key), keep the backup codes, prove it with a code. */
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
    <ol className="m-0 flex list-none flex-col gap-7 p-0">
      <Step n={1} title="Scan the code with your authenticator app">
        <div className="self-start rounded-[18px] border border-line bg-white p-1.5">
          <QrCode value={enrolment.uri} label="QR code for your authenticator app" />
        </div>
        <p className="m-0 text-[14.5px] text-ink2">
          Can&apos;t scan it? Add a key by hand and type this one. On this phone, <a href={enrolment.uri}>open it in the app</a>.
        </p>
        <div className="flex flex-col items-start gap-2">
          <code
            data-setup-key
            className="block w-full rounded-[10px] bg-bg2 px-3 py-2 font-mono text-[14px] leading-relaxed font-semibold tracking-wide break-normal text-ink"
          >
            {groupKey(enrolment.secret)}
          </code>
          <CopyButton text={enrolment.secret} label="Copy key" />
        </div>
      </Step>
      <Step n={2} title="Keep your backup codes">
        <p className="m-0 text-[14.5px] text-ink2">If you lose your phone, each code signs you in once. Store them in a password manager.</p>
        <BackupCodes codes={enrolment.backupCodes} />
      </Step>
      <Step n={3} title="Enter the 6-digit code it shows">
        <form onSubmit={confirm} className="flex flex-col gap-4">
          <label className="field">
            6-digit code from the app
            <input className="input" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} />
          </label>
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <button type="submit" className="btn bp" disabled={pending}>
            {pending ? "Checking…" : "Turn on two-factor"}
          </button>
        </form>
      </Step>
    </ol>
  );
}
