"use client";

import { useActionState, useEffect, useRef } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { Turnstile } from "@/components/forms/turnstile";
import { INITIAL_FORM_STATE } from "@/modules/forms";
import { submitTestimonial } from "@/modules/showcase/request-actions";
import { fmt } from "@/modules/site/strings";
import s from "./request.module.css";

/** Name, email (private), role, company, their words, an optional rating and permission to publish. */
export type RequestLabels = {
  quote: string;
  consent: string;
  send: string;
  thanksTitle: string;
  thanksText: string;
  name: string;
  email: string;
  neverShown: string;
  role: string;
  company: string;
  rating: string;
  optional: string;
  ratingNone: string;
  /** "{n} of 5" */
  ratingN: string;
  sending: string;
};

export function RequestForm({ token, labels: L }: { token: string; labels: RequestLabels }) {
  const [state, formAction, pending] = useActionState(submitTestimonial, INITIAL_FORM_STATE);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const errRef = useRef<HTMLDivElement>(null);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};

  useEffect(() => {
    if (state.status === "success") doneRef.current?.focus();
    else if (state.status === "error") errRef.current?.focus();
  }, [state]);

  if (state.status === "success") {
    return (
      <div className={s.card}>
        <h2 ref={doneRef} tabIndex={-1} className="h3" style={{ margin: 0 }}>
          {L.thanksTitle}
        </h2>
        <p style={{ margin: "12px 0 0", color: "var(--ink2)" }}>{L.thanksText}</p>
      </div>
    );
  }

  const field = (name: string) => ({
    id: `tr-${name}`,
    name,
    "aria-invalid": errors[name] ? (true as const) : undefined,
    "aria-describedby": errors[name] ? `tr-${name}-err` : undefined,
  });
  const err = (name: string) =>
    errors[name] ? (
      <p id={`tr-${name}-err`} className={s.fieldErr}>
        {errors[name]}
      </p>
    ) : null;

  return (
    <form action={formAction} className={s.card} aria-labelledby="tr-h" data-testid="testimonial-request">
      <input type="hidden" name="token" value={token} />
      <div className={s.pair}>
        <div>
          <label className={s.label} htmlFor="tr-name">
            {L.name}
          </label>
          <input {...field("name")} className={s.input} type="text" autoComplete="name" maxLength={80} required />
          {err("name")}
        </div>
        <div>
          <label className={s.label} htmlFor="tr-email">
            {L.email} <span className={s.opt}>{L.neverShown}</span>
          </label>
          <input {...field("email")} className={s.input} type="email" inputMode="email" autoComplete="email" maxLength={200} required />
          {err("email")}
        </div>
        <div>
          <label className={s.label} htmlFor="tr-role">
            {L.role} <span className={s.opt}>{L.optional}</span>
          </label>
          <input {...field("role")} className={s.input} type="text" autoComplete="organization-title" maxLength={120} />
          {err("role")}
        </div>
        <div>
          <label className={s.label} htmlFor="tr-company">
            {L.company} <span className={s.opt}>{L.optional}</span>
          </label>
          <input {...field("company")} className={s.input} type="text" autoComplete="organization" maxLength={120} />
          {err("company")}
        </div>
      </div>

      <label className={s.label} htmlFor="tr-quote" style={{ marginTop: 20 }}>
        {L.quote}
      </label>
      <textarea {...field("quote")} className={s.input} rows={6} minLength={20} maxLength={1200} required />
      {err("quote")}

      <label className={s.label} htmlFor="tr-rating" style={{ marginTop: 20 }}>
        {L.rating} <span className={s.opt}>{L.optional}</span>
      </label>
      <select {...field("rating")} className={s.input} defaultValue="">
        <option value="">{L.ratingNone}</option>
        {[5, 4, 3, 2, 1].map((n) => (
          <option key={n} value={String(n)}>
            {fmt(L.ratingN, { n })}
          </option>
        ))}
      </select>
      {err("rating")}

      <div className={s.consent}>
        <input {...field("consent")} type="checkbox" value="on" required />
        <label htmlFor="tr-consent">{L.consent}</label>
      </div>
      {err("consent")}
      <Honeypot />

      {state.status === "error" && state.message ? (
        <div ref={errRef} tabIndex={-1} className={s.error} role="alert">
          {state.message}
        </div>
      ) : null}

      <div style={{ marginTop: 24 }}>
        <Turnstile />
      </div>
      <div className={s.foot}>
        <button type="submit" className="btn bp" disabled={pending}>
          {pending ? L.sending : L.send}
        </button>
      </div>
    </form>
  );
}
