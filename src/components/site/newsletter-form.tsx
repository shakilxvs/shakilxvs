"use client";

import Link from "next/link";
import { useActionState, useId } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { keepFieldsSubmit } from "@/components/forms/keep-fields";
import { subscribe } from "@/modules/email/public-actions";
import { INITIAL_FORM_STATE } from "@/modules/forms/types";

export type NewsletterLabels = {
  aria: string;
  label: string;
  placeholder: string;
  submit: string;
  sending: string;
  consent: string;
  privacy: string;
};

const DEFAULT_LABELS: NewsletterLabels = {
  aria: "Studio updates",
  label: "Studio updates, a few times a month",
  placeholder: "you@example.com",
  submit: "Subscribe",
  sending: "Sending…",
  consent: "Email me updates. I can unsubscribe in one click. See the",
  privacy: "privacy notice",
};

/** Footer sign-up. Double opt-in: we email a confirm link before adding anyone. Labels: Admin → Strings. */
export function NewsletterForm({ labels = DEFAULT_LABELS }: { labels?: NewsletterLabels }) {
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
    <form onSubmit={keepFieldsSubmit(action, pending)} aria-label={labels.aria} className="flex w-full max-w-[460px] flex-col gap-3" noValidate>
      <label htmlFor={`${id}-email`} className="text-[15px] font-bold text-on-deep">
        {labels.label}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder={labels.placeholder}
          maxLength={200}
          aria-invalid={err?.fieldErrors?.email ? true : undefined}
          className="min-h-[48px] min-w-0 flex-1 basis-[200px] rounded-[var(--r1)] border-0 bg-deep2 px-4 text-base text-on-deep shadow-[inset_0_0_0_1.5px_var(--deep-line)] placeholder:text-on-deep2 focus-visible:shadow-[inset_0_0_0_2px_var(--lilac)]"
        />
        <button type="submit" className="btn bl" disabled={pending} style={{ minHeight: 48 }}>
          {pending ? labels.sending : labels.submit}
        </button>
      </div>
      <label className="flex min-h-[44px] cursor-pointer items-start gap-3 py-1 text-sm text-on-deep2">
        <input type="checkbox" name="consent" value="on" required className="mt-px size-5 flex-none cursor-pointer accent-[var(--lilac)]" />
        <span>
          {labels.consent}{" "}
          <Link href="/privacy" className="text-on-deep2! underline">
            {labels.privacy}
          </Link>
          .
        </span>
      </label>
      <Honeypot />
      {err ? (
        <p role="alert" className="m-0 text-sm font-semibold text-[color-mix(in_srgb,var(--danger)_40%,var(--on-deep))]">
          {err.message}
        </p>
      ) : null}
    </form>
  );
}
