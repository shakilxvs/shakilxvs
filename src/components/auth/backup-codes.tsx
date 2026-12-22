"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { FormMessage } from "./auth-card";
import { CopyButton } from "./copy-button";

/** Backup codes in a grid, with copy and download (a local text file, made in the browser). */
export function BackupCodes({ codes }: { codes: readonly string[] }) {
  const text = `shakilxvs backup codes\nEach code signs you in once.\n\n${codes.join("\n")}\n`;
  return (
    <div className="flex flex-col gap-3">
      <ul
        aria-label="Backup codes"
        className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-1.5 rounded-[14px] bg-bg2 px-4 py-3.5 font-mono text-[14px] text-ink max-[380px]:grid-cols-1"
      >
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={codes.join("\n")} label="Copy codes" />
        <button
          type="button"
          className="btn bs min-h-10 px-4 text-[14px]"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
            const a = Object.assign(document.createElement("a"), {
              href: url,
              download: "shakilxvs-backup-codes.txt",
            });
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
        >
          Download
        </button>
      </div>
    </div>
  );
}

/** Replaces every backup code with a new set (the old ones stop working). Needs the password again. */
export function NewBackupCodes() {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (codes) {
    return (
      <div className="flex flex-col gap-3">
        <FormMessage tone="info">New codes are ready. The old ones no longer work.</FormMessage>
        <BackupCodes codes={codes} />
      </div>
    );
  }
  if (!open) {
    return (
      <button type="button" className="btn bs" onClick={() => setOpen(true)}>
        Make new backup codes
      </button>
    );
  }
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const password = String(new FormData(e.currentTarget).get("password") ?? "");
        setPending(true);
        setError(null);
        const { data, error } = await authClient.twoFactor.generateBackupCodes({
          password,
        });
        setPending(false);
        if (error || !data) return setError(error?.status === 429 ? "Too many attempts. Wait a minute." : "Password is incorrect.");
        setCodes(data.backupCodes);
      }}
    >
      <label className="field">
        Confirm your password
        <input className="input" type="password" name="password" autoComplete="current-password" required autoFocus />
      </label>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? "Please wait…" : "Replace my backup codes"}
      </button>
    </form>
  );
}
