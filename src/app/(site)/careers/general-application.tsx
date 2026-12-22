"use client";

import Link from "next/link";
import { type ChangeEvent, useActionState, useEffect, useRef, useState } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { Turnstile } from "@/components/forms/turnstile";
import { INITIAL_FORM_STATE } from "@/modules/forms";
import { submitGeneralApplication } from "@/modules/recruitment/actions";
import { linkGaps, t } from "@/modules/site/strings";
import s from "./careers.module.css";

type Option = { value: string; label: string };
/** `careers.general.*` from Admin → Texts (General application); missing keys show the defaults. */
type Labels = Partial<Record<string, string>>;
type L = (key: string, vars?: Record<string, string | number>) => string;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const EMPTY = { name: "", email: "", discipline: "", cvUrl: "", portfolioUrl: "", note: "", consent: false };

/** General application: gated on name, email, CV link and consent, then a sent state. */
export function GeneralApplication({
  disciplines,
  replyWindow = "",
  showPlaceholders = false,
  labels = {},
}: {
  disciplines: Option[];
  replyWindow?: string;
  showPlaceholders?: boolean;
  labels?: Labels;
}) {
  const l: L = (key, vars) => t(labels, key, vars);
  // Remounting the form resets the action state for "Send another".
  const [round, setRound] = useState(0);
  const sentNote = replyWindow
    ? l("careers.general.reply_window", { window: replyWindow })
    : showPlaceholders
      ? l("careers.general.reply_window", { window: "[Reply window]" })
      : l("careers.general.read_every");
  return <ApplicationForm key={round} l={l} disciplines={disciplines} sentNote={sentNote} onReset={() => setRound((r) => r + 1)} />;
}

function ApplicationForm({ l, disciplines, sentNote, onReset }: { l: L; disciplines: Option[]; sentNote: string; onReset: () => void }) {
  const [state, action, pending] = useActionState(submitGeneralApplication, INITIAL_FORM_STATE);
  const [v, setV] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const sentRef = useRef<HTMLHeadingElement>(null);

  const sent = state.status === "success";
  useEffect(() => {
    if (sent) sentRef.current?.focus();
  }, [sent]);

  const missing = [
    !v.name.trim() && l("careers.general.missing.name"),
    !EMAIL_RE.test(v.email.trim()) && l("careers.general.missing.email"),
    !v.cvUrl.trim() && l("careers.general.missing.cv"),
    !v.consent && l("careers.general.missing.consent"),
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
    const first = v.name.trim().split(" ")[0] || l("careers.general.sent.there");
    return (
      <div className={s.sent} role="status">
        <span className="pill p-ok">{l("careers.general.sent.pill")}</span>
        <h3 ref={sentRef} tabIndex={-1} className="h2" style={{ fontSize: "clamp(32px, 3.4vw, 48px)" }}>
          {l("careers.general.sent.title")}
        </h3>
        <p className="lead" style={{ margin: 0 }}>
          {l("careers.general.sent.text", { first, note: sentNote })}
        </p>
        {state.ref && state.ref !== "OK" ? (
          <p style={{ margin: 0, color: "var(--ink2)" }}>{l("careers.general.sent.reference", { ref: state.ref })}</p>
        ) : null}
        <button type="button" className="btn bs" onClick={onReset}>
          {l("careers.general.sent.again")}
        </button>
      </div>
    );
  }

  return (
    <form
      className={`${s.fm} ${s.fmPlain}`}
      action={action}
      aria-label={l("careers.general.aria")}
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
        <label htmlFor="ga-name">{l("careers.general.name")}</label>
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
        <label htmlFor="ga-email">{l("careers.general.email")}</label>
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
          {l("careers.general.discipline")} <span style={{ color: "var(--ink3)", fontWeight: 500 }}>{l("careers.general.optional")}</span>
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
        <label htmlFor="ga-cv">{l("careers.general.cv")}</label>
        <span id="ga-cv-help" className={s.help}>
          {l("careers.general.cv_help")}
        </span>
        <input
          id="ga-cv"
          name="cvUrl"
          type="url"
          inputMode="url"
          placeholder={l("careers.general.url_placeholder")}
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
          {l("careers.general.portfolio")} <span style={{ color: "var(--ink3)", fontWeight: 500 }}>{l("careers.general.optional")}</span>
        </label>
        <input
          id="ga-link"
          name="portfolioUrl"
          type="url"
          inputMode="url"
          placeholder={l("careers.general.url_placeholder")}
          className={`input ${s.input}`}
          value={v.portfolioUrl}
          onChange={set("portfolioUrl")}
          {...aria("portfolioUrl")}
        />
        {err("portfolioUrl")}
      </div>

      <div className={`field ${s.full}`}>
        <label htmlFor="ga-note">
          {l("careers.general.note")} <span style={{ color: "var(--ink3)", fontWeight: 500 }}>{l("careers.general.optional")}</span>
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
          <ConsentText before={l("careers.general.consent_before")} link={l("careers.general.privacy_link")} after={l("careers.general.consent_after")} />
        </label>
        {err("consent")}
      </div>

      <div className={s.full}>
        <Turnstile />
      </div>

      <div className={`${s.full} ${s.actions}`}>
        <button type="submit" className="btn bp" aria-disabled={blocked || pending}>
          {pending ? l("careers.general.sending") : l("careers.general.submit")}
        </button>
        <span aria-live="polite" style={{ color: state.status === "error" ? "var(--danger)" : "var(--ink2)" }}>
          {state.status === "error" && state.message
            ? state.message
            : blocked
              ? l(tried ? "careers.general.still_needed" : "careers.general.needed", { fields: missing.join(", ") })
              : l("careers.general.ready")}
        </span>
      </div>
    </form>
  );
}

/** The consent sentence around its privacy link (no link text: no link). */
function ConsentText({ before, link, after }: { before: string; link: string; after: string }) {
  if (!link) return <span>{`${before}${after}`}</span>;
  const [lead, tail] = linkGaps(before, after);
  return (
    <span>
      {lead}
      <Link href="/privacy">{link}</Link>
      {tail}
    </span>
  );
}
