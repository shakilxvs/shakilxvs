"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { FormMessage } from "./auth-card";

type Method = "password" | "link";

/** Better Auth's OAuth error codes, in plain words. Anything else gets the generic line. */
const GOOGLE_ERRORS: Record<string, string> = {
  signup_disabled: "That Google account isn't linked to a team member. Sign in with your password, or ask the owner to add this email.",
  account_not_linked: "That Google account isn't linked to a team member. Sign in with your password, or ask the owner to add this email.",
  email_not_verified: "Google hasn't verified that email address.",
};

export function SignInForm({ next, expired, google = false, googleError }: { next: string; expired: boolean; google?: boolean; googleError?: string }) {
  const router = useRouter();
  const [method, setMethod] = useState<Method>("password");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(googleError ? (GOOGLE_ERRORS[googleError] ?? "Google sign-in didn't work. Use your password, or try again.") : null);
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

  async function withGoogle() {
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.social({ provider: "google", callbackURL: next, errorCallbackURL: `/sign-in?next=${encodeURIComponent(next)}` });
    if (error) {
      setError("Google sign-in didn't start. Try again.");
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {expired && <FormMessage tone="info">Your session expired. Sign in again.</FormMessage>}
      {google && !sent ? (
        <>
          <button type="button" className="btn bs" onClick={withGoogle} disabled={pending}>
            Continue with Google
          </button>
          <p className="m-0 text-sm text-ink3">For team members whose email the owner added. Owner accounts use a password and authenticator.</p>
        </>
      ) : null}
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
            // Unchanged plain link; the rule fires only because the CMS /[slug] route matches any one-segment path.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href="/forgot-password" className="self-start text-[15px]">
              Forgot your password or setting it for the first time?
            </a>
          )}
        </form>
      )}
    </div>
  );
}
