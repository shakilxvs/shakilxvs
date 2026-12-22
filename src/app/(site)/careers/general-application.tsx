"use client";

import Link from "next/link";
import { type ChangeEvent, useActionState, useEffect, useRef, useState } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { Turnstile } from "@/components/forms/turnstile";
import { INITIAL_FORM_STATE } from "@/modules/forms";
import { submitGeneralApplication } from "@/modules/recruitment/actions";
import s from "./careers.module.css";

type Option = { value: string; label: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const EMPTY = { name: "", email: "", discipline: "", cvUrl: "", portfolioUrl: "", note: "", consent: false };

/** General application: gated on name, email, CV link and consent, then a sent state. */
export function GeneralApplication({
  disciplines,
  replyWindow = "",
  showPlaceholders = false,
}: {
  disciplines: Option[];
  replyWindow?: string;
  showPlaceholders?: boolean;
}) {
  // Remounting the form resets the action state for "Send another".
  const [round, setRound] = useState(0);
  const sentNote = replyWindow
    ? `We reply within ${replyWindow}.`
    : showPlaceholders
      ? "We reply within [Reply window]."
      : "We read every application.";
  return <ApplicationForm key={round} disciplines={disciplines} sentNote={sentNote} onReset={() => setRound((r) => r + 1)} />;
}

function ApplicationForm({ disciplines, sentNote, onReset }: { disciplines: Option[]; sentNote: string; onReset: () => void }) {
  const [state, action, pending] = useActionState(submitGeneralApplication, INITIAL_FORM_STATE);
  const [v, setV] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const sentRef = useRef<HTMLHeadingElement>(null);

  const sent = state.status === "success";
  useEffect(() => {
    if (sent) sentRef.current?.focus();
  }, [sent]);

  const missing = [
    !v.name.trim() && "name",
    !EMAIL_RE.test(v.email.trim()) && "email",
    !v.cvUrl.trim() && "CV link",
    !v.consent && "consent",
  ].filter(Boolean) as string[];
  const blocked = missing.length > 0;
  const fe = state.fieldErrors ?? {};
  const set = (k: keyof typeof EMPTY) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const err = (k: string) =>
    fe[k] ? (
      <p id={`ga-${k}-err`} className={s.err}>
        {fe[k]}
      </p>
    ) : null;
  const aria = (k: string, help?: string) => ({
    "aria-invalid": fe[k] ? true : undefined,
    "aria-describedby": [help, fe[k] ? `ga-${k}-err` : ""].filter(Boolean).join(" ") || undefined,
  });

  if (sent) {
    const first = v.name.trim().split(" ")[0] || "there";
    return (
      <div className={s.sent} role="status">
        <span className="pill p-ok">Sent</span>
        <h3 ref={sentRef} tabIndex={-1} className="h2" style={{ fontSize: "clamp(32px, 3.4vw, 48px)" }}>
          Application sent.
        </h3>
        <p className="lead" style={{ margin: 0 }}>
          Thanks, {first}. {sentNote}
        </p>
        {state.ref && state.ref !== "OK" ? <p style={{ margin: 0, color: "var(--ink2)" }}>Reference {state.ref}</p> : null}
        <button type="button" className="btn bs" onClick={onReset}>
          Send another
        </button>
      </div>
    );
  }

  return (
    <form
      className={`${s.fm} ${s.fmPlain}`}
      action={action}
      aria-label="General application"
      noValidate
      onSubmit={(e) => {
        if (blocked || pending) {
          e.preventDefault();
          setTried(true);
        }
      }}
    >
      <Honeypot />
      <div className="field">
        <label htmlFor="ga-name">Name</label>
        <input
          id="ga-name"
          name="name"
          className={`input ${s.input}`}
          autoComplete="name"
          required
          value={v.name}
          onChange={set("name")}
          {...aria("name")}
        />
        {err("name")}
      </div>
      <div className="field">
        <label htmlFor="ga-email">Email</label>
        <input
          id="ga-email"
          name="email"
          type="email"
          className={`input ${s.input}`}
          autoComplete="email"
          required
          value={v.email}
          onChange={set("email")}
          {...aria("email")}
        />
        {err("email")}
      </div>

      <fieldset className={`${s.fieldset} ${s.full}`}>
        <legend className={s.legend}>
          Discipline <span style={{ color: "var(--ink3)", fontWeight: 500 }}>Optional</span>
        </legend>
        <div className={s.chips}>
          {disciplines.map((d) => (
            <label key={d.value} className={s.chip}>
              <input
                type="radio"
                name="discipline"
                value={d.value}
                checked={v.discipline === d.value}
                onChange={() => setV((x) => ({ ...x, discipline: d.value }))}
              />
              {d.label}
            </label>
          ))}
        </div>
        {err("discipline")}
      </fieldset>

      <div className={`field ${s.full}`}>
        <label htmlFor="ga-cv">Link to your CV</label>
        <span id="ga-cv-help" className={s.help}>
          A PDF on Google Drive, Dropbox or similar. Check the link opens without a sign-in.
        </span>
        <input
          id="ga-cv"
          name="cvUrl"
          type="url"
          inputMode="url"
          placeholder="https://"
          className={`input ${s.input}`}
          required
          value={v.cvUrl}
          onChange={set("cvUrl")}
          {...aria("cvUrl", "ga-cv-help")}
        />
        {err("cvUrl")}
      </div>

      <div className={`field ${s.full}`}>
        <label htmlFor="ga-link">
          Portfolio, GitHub or LinkedIn <span style={{ color: "var(--ink3)", fontWeight: 500 }}>Optional</span>
        </label>
        <input
          id="ga-link"
          name="portfolioUrl"
          type="url"
          inputMode="url"
          placeholder="https://"
          className={`input ${s.input}`}
          value={v.portfolioUrl}
          onChange={set("portfolioUrl")}
          {...aria("portfolioUrl")}
        />
        {err("portfolioUrl")}
      </div>

      <div className={`field ${s.full}`}>
        <label htmlFor="ga-note">
          What would you like to work on? <span style={{ color: "var(--ink3)", fontWeight: 500 }}>Optional</span>
        </label>
        <textarea id="ga-note" name="note" className={`input ${s.input}`} maxLength={4000} value={v.note} onChange={set("note")} {...aria("note")} />
        {err("note")}
      </div>

      <div className={s.full}>
        <label className={s.consent}>
          <input
            type="checkbox"
            name="consent"
            checked={v.consent}
            onChange={(e) => setV((x) => ({ ...x, consent: e.target.checked }))}
            {...aria("consent")}
          />
          <span>
            I agree that shakilxvs may store my application for this and future roles. Read the{" "}
            <Link href="/privacy">privacy notice</Link>.
          </span>
        </label>
        {err("consent")}
      </div>

      <div className={s.full}>
        <Turnstile />
      </div>

      <div className={`${s.full} ${s.actions}`}>
        <button type="submit" className="btn bp" aria-disabled={blocked || pending}>
          {pending ? "Sending..." : "Send application"}
        </button>
        <span aria-live="polite" style={{ color: state.status === "error" ? "var(--danger)" : "var(--ink2)" }}>
          {state.status === "error" && state.message
            ? state.message
            : blocked
              ? `${tried ? "Still needed" : "Needed"}: ${missing.join(", ")}.`
              : "Ready to send."}
        </span>
      </div>
    </form>
  );
}
