"use client";

import Link from "next/link";
import { useActionState, useId } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { subscribe } from "@/modules/email/public-actions";
import { INITIAL_FORM_STATE } from "@/modules/forms/types";

/** Footer sign-up. Double opt-in: we email a confirm link before adding anyone. */
export function NewsletterForm() {
  const [state, action, pending] = useActionState(subscribe, INITIAL_FORM_STATE);
  const id = useId();
  if (state.status === "success") {
    return (
      <p role="status" className="m-0 max-w-[44ch] text-[15px] text-on-deep">
        {state.message}
      </p>
    );
  }
  const err = state.status === "error" ? state : null;
  return (
    <form action={action} aria-label="Studio updates" className="flex w-full max-w-[460px] flex-col gap-3" noValidate>
      <label htmlFor={`${id}-email`} className="text-[15px] font-bold text-on-deep">
        Studio updates, a few times a month
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          maxLength={200}
          aria-invalid={err?.fieldErrors?.email ? true : undefined}
          className="min-h-[48px] min-w-0 flex-1 basis-[200px] rounded-full border-0 bg-deep2 px-5 text-base text-on-deep shadow-[inset_0_0_0_1.5px_var(--deep-line)] placeholder:text-on-deep2 focus-visible:shadow-[inset_0_0_0_2px_var(--lilac)]"
        />
        <button type="submit" className="btn bl" disabled={pending} style={{ minHeight: 48 }}>
          {pending ? "Sending…" : "Subscribe"}
        </button>
      </div>
      <label className="flex items-start gap-2.5 text-sm text-on-deep2">
        <input type="checkbox" name="consent" value="on" required className="mt-0.5 size-[18px] flex-none accent-[var(--lilac)]" />
        <span>
          Email me updates. I can unsubscribe in one click. See the{" "}
          <Link href="/privacy" className="text-on-deep2! underline">
            privacy notice
          </Link>
          .
        </span>
      </label>
      <Honeypot />
      {err ? (
        <p role="alert" className="m-0 text-sm font-semibold text-[#FFB4AB]">
          {err.message}
        </p>
      ) : null}
    </form>
  );
}
