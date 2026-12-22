"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { Turnstile } from "@/components/forms/turnstile";
import { trackOrderAction, type TrackState } from "@/modules/shop/actions";
import s from "../shop.module.css";

const INITIAL: TrackState = { status: "idle" };

/** Order number plus the email or phone used at checkout. */
export function TrackForm({ defaultRef = "", expired = false }: { defaultRef?: string; expired?: boolean }) {
  const [state, formAction, pending] = useActionState(trackOrderAction, INITIAL);
  const errRef = useRef<HTMLParagraphElement>(null);
  const fe = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.status === "error") errRef.current?.focus();
  }, [state]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form className={s.track} onSubmit={onSubmit} noValidate>
      {expired && state.status === "idle" ? <p className={s.notice}>That link has expired. Enter your details to see the order.</p> : null}
      {state.status === "error" ? (
        <p ref={errRef} tabIndex={-1} className={s.notice} role="alert">
          {state.message}
        </p>
      ) : null}
      <label className="field" htmlFor="tr-ref">
        Order number
        <input
          id="tr-ref"
          name="ref"
          className="input"
          defaultValue={defaultRef}
          placeholder="SX-7K2P9QXA"
          autoCapitalize="characters"
          spellCheck={false}
          required
          aria-invalid={fe.ref ? true : undefined}
          aria-describedby={fe.ref ? "tr-ref-err" : undefined}
        />
        {fe.ref ? (
          <span id="tr-ref-err" className={s.err}>
            {fe.ref}
          </span>
        ) : null}
      </label>
      <label className="field" htmlFor="tr-contact">
        Email or phone
        <input
          id="tr-contact"
          name="contact"
          className="input"
          autoComplete="email"
          required
          aria-invalid={fe.contact ? true : undefined}
          aria-describedby={fe.contact ? "tr-contact-err" : undefined}
        />
        {fe.contact ? (
          <span id="tr-contact-err" className={s.err}>
            {fe.contact}
          </span>
        ) : null}
      </label>
      <Honeypot />
      <Turnstile />
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? "Looking…" : "Find my order"}
      </button>
    </form>
  );
}
