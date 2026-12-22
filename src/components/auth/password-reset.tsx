"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { FormMessage } from "./auth-card";

/** Asks for a one-time link to set a password (also how a new admin sets the first one). */
export function ForgotPasswordForm() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    setPending(true);
    setError(null);
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setPending(false);
    // Same answer whether or not the account exists.
    if (error?.status === 429) setError("Too many requests. Wait a minute and try again.");
    else setSent(true);
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-5">
        <FormMessage tone="info">If that email has an account, a link to set a password is on its way. It works once and expires in 1 hour.</FormMessage>
        <Link href="/sign-in" className="btn bs">
          Back to sign in
        </Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <label className="field">
        Email
        <input className="input" type="email" name="email" autoComplete="email" required maxLength={254} />
      </label>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? "Please wait…" : "Email me a link"}
      </button>
      <Link href="/sign-in" className="text-[15px]">
        Back to sign in
      </Link>
    </form>
  );
}

/** Sets the new password with the token from the emailed link. */
export function ResetPasswordForm({ token }: { token: string | null }) {
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token) {
    return (
      <div className="flex flex-col gap-5">
        <FormMessage tone="error">This link is invalid or has expired. Ask for a new one.</FormMessage>
        <Link href="/forgot-password" className="btn bp">
          Get a new link
        </Link>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("confirm") ?? "")) return setError("The two passwords don't match.");
    setPending(true);
    setError(null);
    const { error } = await authClient.resetPassword({ newPassword: password, token: token! });
    setPending(false);
    if (error) setError(error.status === 400 ? "This link is invalid or has expired. Ask for a new one." : "Couldn't save the password. Try again.");
    else setDone(true);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-5">
        <FormMessage tone="info">Password saved. Sign in with it now.</FormMessage>
        <Link href="/sign-in" className="btn bp">
          Sign in
        </Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <label className="field">
        New password
        <input className="input" type="password" name="password" autoComplete="new-password" required minLength={12} maxLength={128} />
      </label>
      <label className="field">
        Type it again
        <input className="input" type="password" name="confirm" autoComplete="new-password" required minLength={12} maxLength={128} />
      </label>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
