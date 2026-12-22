"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { Turnstile } from "@/components/forms/turnstile";
import { INITIAL_FORM_STATE, type FormState } from "@/modules/forms";
import { submitContact } from "@/modules/inquiries/contact-actions";
import { bareLabel, type ContactField, type ContactRoute } from "@/modules/inquiries/routes";
import { fmt, linkGaps } from "@/modules/site/strings";
import type { BriefLabels } from "./brief-labels";
import s from "./contact.module.css";

const ERR_ID = "contact-err";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Quick checks before sending; the server re-validates everything with Zod. */
function check(fd: FormData, route: ContactRoute, L: BriefLabels): Record<string, string> {
  const out: Record<string, string> = {};
  if (!String(fd.get("name") ?? "").trim()) out.name = L["form.contact.err.name"];
  if (!EMAIL_RE.test(String(fd.get("email") ?? "").trim())) out.email = L["form.contact.err.email"];
  for (const f of route.fields) {
    if (f.required && !String(fd.get(f.name) ?? "").trim())
      out[f.name] = f.kind === "select" ? L["contact.form.err.pick"] : fmt(L["contact.form.err.required"], { field: bareLabel(f.label).toLowerCase() });
  }
  if (!String(fd.get("message") ?? "").trim()) out.message = L["contact.form.err.message"];
  if (fd.get("consent") !== "on") out.consent = L["form.contact.err.consent"];
  return out;
}

/**
 * The short contact form for every route but the project brief: name, email, company, the
 * route's own fields and a message. Same bot checks and inbox as the brief.
 */
export function ContactForm({
  route,
  replyWindow,
  showPlaceholders,
  labels: L,
}: {
  route: ContactRoute;
  replyWindow: string;
  showPlaceholders: boolean;
  labels: BriefLabels;
}) {
  const [state, formAction, pending] = useActionState(submitContact, INITIAL_FORM_STATE);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);
  const errRef = useRef<HTMLDivElement>(null);

  const server = state === dismissed ? INITIAL_FORM_STATE : state;
  const sent = server.status === "success";
  const errors = Object.keys(local).length ? local : server.status === "error" ? (server.fieldErrors ?? {}) : {};
  const formMessage = Object.keys(local).length ? L["contact.form.err.fields"] : server.status === "error" ? server.message : undefined;

  useEffect(() => {
    if (sent) sentRef.current?.focus();
    else if (server.status === "error") errRef.current?.focus();
  }, [sent, server]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    const found = check(data, route, L);
    setLocal(found);
    setDismissed(state);
    if (Object.keys(found).length) {
      const first = Object.keys(found)[0];
      requestAnimationFrame(() => document.getElementById(`contact-${first}`)?.focus());
      return;
    }
    setFirstName(String(data.get("name") ?? "").trim().split(/\s+/)[0] ?? "");
    setEmail(String(data.get("email") ?? "").trim());
    // Dispatched by hand so React keeps the typed values if the server asks for a fix.
    startTransition(() => formAction(data));
  }

  function again() {
    formRef.current?.reset();
    setLocal({});
    setDismissed(state);
    (window as { turnstile?: { reset: () => void } }).turnstile?.reset();
  }

  const invalid = (name: string) => (errors[name] ? { "aria-invalid": true as const, "aria-describedby": `contact-${name}-err` } : {});
  const fieldError = (name: string) =>
    errors[name] ? (
      <p id={`contact-${name}-err`} className={s.note} style={{ margin: "6px 0 0", color: "var(--danger)", fontWeight: 600 }}>
        {errors[name]}
      </p>
    ) : null;

  return (
    <div className={s.card}>
      {sent ? (
        <div className={`${s.sent} swap`}>
          <span className={s.doneIcon} aria-hidden="true">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
              <path d="M5 12l5 5 9-10" />
            </svg>
          </span>
          <h2 ref={sentRef} tabIndex={-1} className={s.stq} style={{ margin: 0, fontSize: "clamp(34px, 3.6vw, 52px)" }}>
            {firstName ? fmt(L["form.contact.success.title"], { first: firstName }) : L["form.contact.success.title_anon"]}
          </h2>
          <p className="lead" style={{ margin: 0 }}>
            {fmt(L["form.contact.success.reply_to"], { email: email || L["form.contact.success.inbox"] })}
          </p>
          {server.ref ? (
            <p style={{ margin: 0, color: "var(--ink2)" }}>
              {L["form.contact.success.reference"].split("{ref}").map((part, i) => (
                <span key={i}>
                  {i > 0 ? <strong>{server.ref}</strong> : null}
                  {part}
                </span>
              ))}
            </p>
          ) : null}
          {replyWindow ? (
            <p style={{ margin: 0, color: "var(--ink2)" }}>{fmt(L["form.contact.reply_window"], { window: replyWindow })}</p>
          ) : showPlaceholders ? (
            <span className="tag">[Reply window]</span>
          ) : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 8 }}>
            <Link href="/work" className="btn bp">
              {L["form.contact.success.see_work"]}
            </Link>
            <button type="button" className="btn bs" onClick={again}>
              {L["contact.form.again"]}
            </button>
          </div>
        </div>
      ) : null}

      <form ref={formRef} onSubmit={onSubmit} noValidate hidden={sent} aria-labelledby="contact-h">
        <h2 id="contact-h" tabIndex={-1} className={s.stq} style={{ marginBottom: 8 }}>
          {route.title}
        </h2>
        <p style={{ margin: "0 0 28px", color: "var(--ink2)" }}>{route.hint}.</p>
        <input type="hidden" name="route" value={route.slug} />

        <div className={s.pair}>
          <div>
            <label className={s.label} htmlFor="contact-name">
              {L["form.common.name"]}
            </label>
            <input id="contact-name" name="name" className={s.input} type="text" autoComplete="name" maxLength={120} aria-required="true" {...invalid("name")} />
            {fieldError("name")}
          </div>
          <div>
            <label className={s.label} htmlFor="contact-email">
              {L["form.common.email"]}
            </label>
            <input
              id="contact-email"
              name="email"
              className={s.input}
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={200}
              aria-required="true"
              {...invalid("email")}
            />
            {fieldError("email")}
          </div>
        </div>

        <label className={s.label} htmlFor="contact-company" style={{ marginTop: 16 }}>
          {L["form.contact.company"]}
        </label>
        <input id="contact-company" name="company" className={s.input} type="text" autoComplete="organization" maxLength={160} {...invalid("company")} />
        {fieldError("company")}

        {route.fields.map((f) => (
          <ExtraField key={f.name} field={f} choose={L["contact.form.choose"]} invalid={invalid(f.name)} error={fieldError(f.name)} />
        ))}

        <label className={s.label} htmlFor="contact-message" style={{ marginTop: 16 }}>
          {route.messageLabel}
        </label>
        <textarea id="contact-message" name="message" className={s.input} maxLength={4000} aria-required="true" {...invalid("message")} />
        {fieldError("message")}

        <div className={s.consent}>
          <input id="contact-consent" type="checkbox" name="consent" value="on" {...invalid("consent")} />
          <label htmlFor="contact-consent">
            <ConsentLabel before={L["form.contact.consent_before"]} link={L["form.contact.privacy_link"]} after={L["form.contact.consent_after"]} />
          </label>
        </div>
        {fieldError("consent")}
        <Honeypot />

        {formMessage ? (
          <div ref={errRef} id={ERR_ID} tabIndex={-1} className={s.error} role="alert">
            {formMessage}
          </div>
        ) : null}

        <div style={{ marginTop: 24 }}>
          <Turnstile />
        </div>

        <div className={s.foot}>
          <span className={s.note}>{L["contact.form.required_note"]}</span>
          <button type="submit" className="btn bp" disabled={pending}>
            {pending ? L["form.contact.sending"] : route.support ? L["contact.form.send_support"] : L["contact.form.send"]}
          </button>
        </div>
      </form>
    </div>
  );
}

function ExtraField({ field: f, choose, invalid, error }: { field: ContactField; choose: string; invalid: Record<string, unknown>; error: ReactNode }) {
  const id = `contact-${f.name}`;
  return (
    <>
      <label className={s.label} htmlFor={id} style={{ marginTop: 16 }}>
        {f.label}
      </label>
      {f.hint ? (
        <p id={`${id}-hint`} className={s.note} style={{ margin: "-4px 0 8px" }}>
          {f.hint}
        </p>
      ) : null}
      {f.kind === "select" ? (
        <select
          id={id}
          name={f.name}
          className={s.input}
          defaultValue={f.defaultValue ?? ""}
          aria-required={f.required || undefined}
          aria-describedby={f.hint ? `${id}-hint` : undefined}
          {...invalid}
        >
          {f.defaultValue ? null : <option value="">{choose}</option>}
          {f.options.map((o, i) => (
            <option key={o} value={o}>
              {f.optionLabels?.[i] || o}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          name={f.name}
          className={s.input}
          type={f.kind === "url" ? "url" : "text"}
          inputMode={f.kind === "url" ? "url" : undefined}
          maxLength={f.kind === "text" ? f.max : 400}
          placeholder={f.placeholder}
          aria-required={f.required || undefined}
          aria-describedby={f.hint ? `${id}-hint` : undefined}
          {...invalid}
        />
      )}
      {error}
    </>
  );
}

/** The consent sentence: before, the privacy link, after (Admin → Texts). No link text: no link. */
function ConsentLabel({ before, link, after }: { before: string; link: string; after: string }) {
  if (!link) return <>{`${before}${after}`}</>;
  const [lead, tail] = linkGaps(before, after);
  return (
    <>
      {lead}
      <Link href="/privacy" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>
        {link}
      </Link>
      {tail}
    </>
  );
}
