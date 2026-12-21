"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { FormMessage } from "./auth-card";

type Method = "password" | "link";

export function SignInForm({ next, expired }: { next: string; expired: boolean }) {
  const router = useRouter();
  const [method, setMethod] = useState<Method>("password");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // A session past its 7-day cap is still in the cookie: clear it before signing in again.
  useEffect(() => {
    if (expired) void authClient.signOut();
  }, [expired]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    setPending(true);
    setError(null);
    try {
      if (method === "link") {
        const { error } = await authClient.signIn.magicLink({ email, callbackURL: next });
        if (error) setError("Couldn't send a link right now. Try again in a minute.");
        else setSent(true);
        return;
      }
      const { data, error } = await authClient.signIn.email({ email, password: String(form.get("password") ?? "") });
      if (error) {
        setError(error.status === 429 ? "Too many attempts. Wait a minute and try again." : "Email or password is incorrect.");
        return;
      }
      if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
        router.push(`/two-factor?next=${encodeURIComponent(next)}`);
        return;
      }
      // Full navigation so the protected area renders with the new session cookie.
      window.location.assign(next);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {expired && <FormMessage tone="info">Your session expired. Sign in again.</FormMessage>}
      <div role="group" aria-label="Sign-in method" className="seg self-start">
        <button type="button" className="sg" aria-pressed={method === "password"} onClick={() => setMethod("password")}>
          Password
        </button>
        <button type="button" className="sg" aria-pressed={method === "link"} onClick={() => setMethod("link")}>
          Email link
        </button>
      </div>
      {sent ? (
        <FormMessage tone="info">If that email has an account, a sign-in link is on its way. It works once and expires in 10 minutes.</FormMessage>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate={false}>
          <label className="field">
            Email
            <input className="input" type="email" name="email" autoComplete="email" required maxLength={254} />
          </label>
          {method === "password" && (
            <label className="field">
              Password
              <input className="input" type="password" name="password" autoComplete="current-password" required minLength={12} maxLength={128} />
            </label>
          )}
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <button type="submit" className="btn bp" disabled={pending}>
            {pending ? "Please wait…" : method === "password" ? "Sign in" : "Email me a link"}
          </button>
          {method === "password" && (
            <a href="/forgot-password" className="self-start text-[15px]">
              Forgot your password or setting it for the first time?
            </a>
          )}
        </form>
      )}
    </div>
  );
}
