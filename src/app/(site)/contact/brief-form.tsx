"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { Turnstile } from "@/components/forms/turnstile";
import { BackIcon } from "@/components/ui/icons";
import { INITIAL_FORM_STATE, type FormState } from "@/modules/forms";
import {
  BRIEF_STEP_KEYS,
  BRIEF_STEPS,
  BUDGET_KEYS,
  BUDGETS,
  EMPTY_BRIEF,
  PROJECT_TYPES,
  SCOPE_KEYS,
  SCOPES,
  TIMELINE_IDS,
  TIMELINES,
  validateBriefStep,
  type BriefValues,
} from "@/modules/inquiries";
import { submitBrief } from "@/modules/inquiries/actions";
import { fmt, linkGaps } from "@/modules/site/strings";
import { BRIEF_LABEL_DEFAULTS, type BriefLabels } from "./brief-labels";
import s from "./contact.module.css";

const ERR_ID = "brief-err";
const HEADING_ID = "brief-h";
const STEP_COUNT = BRIEF_STEPS.length;

type StepError = { message: string; focusId: string };

/** The field to focus when a step fails its check. */
function focusTarget(step: number, v: BriefValues): string {
  if (step === 1) return `brief-type-0`;
  if (step === 2) return `brief-budget-0`;
  if (step === 3) return `brief-timeline-0`;
  return v.name.trim() ? "brief-email" : "brief-name";
}

const Tick = () => (
  <span className={s.tick}>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
      <path d="M5 12l5 5 9-10" />
    </svg>
  </span>
);

/**
 * Five-step project brief. Answers live in state and travel as hidden inputs, so every step
 * submits the same form; the server action re-validates everything with the Zod schema.
 */
/**
 * `replyWindow` and `showPlaceholders` come from site settings (server); `labels` from
 * Admin → Strings (defaults: today's copy).
 */
export function BriefForm({
  replyWindow = "",
  showPlaceholders = false,
  labels: L = BRIEF_LABEL_DEFAULTS,
}: {
  replyWindow?: string;
  showPlaceholders?: boolean;
  labels?: BriefLabels;
}) {
  const [state, formAction, pending] = useActionState(submitBrief, INITIAL_FORM_STATE);
  const [step, setStep] = useState(1);
  const [v, setV] = useState<BriefValues>(EMPTY_BRIEF);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<StepError | null>(null);
  // A server result the user has moved past (edited, restarted); hidden from then on.
  const [dismissed, setDismissed] = useState<FormState | null>(null);

  const server = state === dismissed ? INITIAL_FORM_STATE : state;
  const sent = server.status === "success";
  const serverError = server.status === "error" ? server : null;

  const headingRef = useRef<HTMLHeadingElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);
  const serverErrRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // Keyboard and screen-reader users land on the new step's question.
  useEffect(() => {
    if (moved.current) headingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (error) document.getElementById(error.focusId)?.focus();
  }, [error]);

  useEffect(() => {
    if (sent) sentRef.current?.focus();
    else if (serverError) serverErrRef.current?.focus();
  }, [sent, serverError]);

  function update(patch: Partial<BriefValues>) {
    setV((prev) => ({ ...prev, ...patch }));
    setError(null);
  }

  function go(n: number) {
    moved.current = true;
    setError(null);
    setDismissed(state);
    setStep(n);
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    // Always handled here: Enter on any step lands in this handler, never a page load.
    e.preventDefault();
    if (pending) return;
    if (step < STEP_COUNT) {
      const message = validateBriefStep(step, v, L);
      if (message) setError({ message, focusId: focusTarget(step, v) });
      else go(step + 1);
      return;
    }
    // Review: every earlier step must still pass, and consent is required.
    for (let n = 1; n < STEP_COUNT; n++) {
      const message = validateBriefStep(n, v, L);
      if (message) {
        go(n);
        setError({ message, focusId: focusTarget(n, v) });
        return;
      }
    }
    if (!consent) {
      setError({ message: L["form.contact.err.consent"], focusId: "brief-consent" });
      return;
    }
    setError(null);
    // Dispatched by hand (not via the form's action prop) so React does not reset the form
    // afterwards and the answers stay in place if the server asks for a fix.
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }

  function restart() {
    setV(EMPTY_BRIEF);
    setConsent(false);
    setError(null);
    setDismissed(state);
    moved.current = true;
    setStep(1);
    (window as { turnstile?: { reset: () => void } }).turnstile?.reset();
  }

  // What visitors read for a stored choice: its text from Admin → Texts, else the value itself.
  const word = (key: string | undefined, fallback: string) => (key && L[key]) || fallback;
  const chosenType = PROJECT_TYPES.find((t) => t.value === v.type);
  const typeLabel = chosenType ? word(`form.contact.type.${chosenType.value}`, chosenType.label) : L["form.contact.review.not_chosen"];
  const scopeLabel = (x: string) => word(SCOPE_KEYS[x as keyof typeof SCOPE_KEYS], x);
  const budgetLabel = (x: string) => word(BUDGET_KEYS[x as keyof typeof BUDGET_KEYS], x);
  const timelineId = (x: string) => TIMELINE_IDS[x as keyof typeof TIMELINE_IDS];
  const timelineLabel = (x: string) => word(timelineId(x) && `form.contact.timeline.${timelineId(x)}`, x);
  const notSpecified = L["form.contact.review.not_specified"];
  const deadline = v.deadline.trim() ? `\n${fmt(L["form.contact.review.deadline"], { deadline: v.deadline.trim() })}` : "";
  const summary: [string, string, number][] = [
    [L["form.contact.review.type"], typeLabel, 1],
    [L["form.contact.review.scope"], v.scope.length ? v.scope.map(scopeLabel).join(", ") : notSpecified, 2],
    [L["form.contact.review.budget"], v.budget ? fmt(L["form.contact.review.budget_value"], { budget: budgetLabel(v.budget) }) : notSpecified, 2],
    [L["form.contact.review.start"], `${v.timeline ? timelineLabel(v.timeline) : notSpecified}${deadline}`, 3],
    [L["form.contact.review.contact"], [v.name.trim(), v.email.trim(), v.company.trim()].filter(Boolean).join("\n"), 4],
    [L["form.contact.review.message"], v.message.trim() || L["form.contact.review.no_message"], 4],
  ];
  const describedBy = error ? ERR_ID : undefined;
  const nameInvalid = step === 4 && !!error && !v.name.trim();
  const emailInvalid = step === 4 && !!error && validateBriefStep(4, { ...v, name: "x" }, L) !== "";
  const firstName = v.name.trim().split(/\s+/)[0];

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
            {fmt(L["form.contact.success.reply_to"], { email: v.email.trim() || L["form.contact.success.inbox"] })}
          </p>
          {server.ref ? (
            <p style={{ margin: 0, color: "var(--ink2)" }}>
              {around(L["form.contact.success.reference"], "{ref}", () => (
                <strong>{server.ref}</strong>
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
            <button type="button" className="btn bs" onClick={restart}>
              {L["form.contact.success.again"]}
            </button>
          </div>
        </div>
      ) : null}

      <form onSubmit={onSubmit} noValidate hidden={sent} aria-label={L["form.contact.aria"]}>
        <ol className={s.progress} aria-label={L["form.contact.progress_aria"]}>
          {BRIEF_STEPS.map((fallback, i) => {
            const n = i + 1;
            return (
              <li key={fallback} className={n < step ? s.done : undefined} aria-current={n === step ? "step" : undefined}>
                <span className={s.bar} />
                <span className={s.progressLabel}>{L[BRIEF_STEP_KEYS[i]] || fallback}</span>
              </li>
            );
          })}
        </ol>
        {/* Phones: the bars have no room for names, so the current step is named here. Screen
            readers already get it from the list above. */}
        <p className={s.stepNow} aria-hidden="true">
          {fmt(L["form.contact.step_named"], { n: step, total: STEP_COUNT, step: BRIEF_STEPS[step - 1] })}
        </p>

        {step === 1 ? (
          <div className="swap">
            <h2 id={HEADING_ID} ref={headingRef} tabIndex={-1} className={s.stq}>
              {L["form.contact.step.type"]}
            </h2>
            <div className={s.options} role="group" aria-labelledby={HEADING_ID} aria-describedby={describedBy}>
              {PROJECT_TYPES.map((t, i) => (
                <button
                  key={t.value}
                  id={`brief-type-${i}`}
                  type="button"
                  className={s.opt}
                  aria-pressed={v.type === t.value}
                  aria-describedby={describedBy}
                  onClick={() => update({ type: t.value })}
                >
                  <Tick />
                  <span>
                    <span className={s.optTitle}>{word(`form.contact.type.${t.value}`, t.label)}</span>
                    <span className={s.optHint}>{word(`form.contact.type_hint.${t.value}`, t.hint)}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="swap">
            <h2 id={HEADING_ID} ref={headingRef} tabIndex={-1} className={s.stq}>
              {L["form.contact.step.scope"]}
            </h2>
            <p className={s.label} id="brief-scope-l">
              {L["form.contact.step.scope_hint"]}
            </p>
            <div className={s.chips} role="group" aria-labelledby="brief-scope-l">
              {SCOPES.map((scope) => {
                const on = v.scope.includes(scope);
                return (
                  <button
                    key={scope}
                    type="button"
                    className={s.chip}
                    aria-pressed={on}
                    onClick={() => update({ scope: on ? v.scope.filter((x) => x !== scope) : [...v.scope, scope] })}
                  >
                    {scopeLabel(scope)}
                  </button>
                );
              })}
            </div>
            <p className={s.label} id="brief-budget-l" style={{ marginTop: 32 }}>
              {L["form.contact.budget_label"]}
            </p>
            <div className={s.chips} role="group" aria-labelledby="brief-budget-l" aria-describedby={describedBy}>
              {BUDGETS.map((budget, i) => (
                <button
                  key={budget}
                  id={`brief-budget-${i}`}
                  type="button"
                  className={s.chip}
                  aria-pressed={v.budget === budget}
                  aria-describedby={describedBy}
                  onClick={() => update({ budget })}
                >
                  {budgetLabel(budget)}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="swap">
            <h2 id={HEADING_ID} ref={headingRef} tabIndex={-1} className={s.stq}>
              {L["form.contact.step.timeline"]}
            </h2>
            <div className={s.options} role="group" aria-labelledby={HEADING_ID} aria-describedby={describedBy}>
              {TIMELINES.map((t, i) => (
                <button
                  key={t.value}
                  id={`brief-timeline-${i}`}
                  type="button"
                  className={s.opt}
                  aria-pressed={v.timeline === t.value}
                  aria-describedby={describedBy}
                  onClick={() => update({ timeline: t.value })}
                >
                  <Tick />
                  <span>
                    <span className={s.optTitle}>{timelineLabel(t.value)}</span>
                    <span className={s.optHint}>{word(`form.contact.timeline_hint.${timelineId(t.value)}`, t.hint)}</span>
                  </span>
                </button>
              ))}
            </div>
            <label className={s.label} htmlFor="brief-deadline" style={{ marginTop: 28 }}>
              {L["form.contact.deadline_label"]}
            </label>
            <input
              id="brief-deadline"
              className={s.input}
              type="text"
              maxLength={60}
              placeholder={L["form.contact.deadline_placeholder"]}
              value={v.deadline}
              onChange={(e) => update({ deadline: e.target.value })}
            />
          </div>
        ) : null}

        {step === 4 ? (
          <div className="swap">
            <h2 id={HEADING_ID} ref={headingRef} tabIndex={-1} className={s.stq}>
              {L["form.contact.step.details"]}
            </h2>
            <div className={s.pair}>
              <div>
                <label className={s.label} htmlFor="brief-name">
                  {L["form.common.name"]}
                </label>
                <input
                  id="brief-name"
                  className={s.input}
                  type="text"
                  autoComplete="name"
                  maxLength={120}
                  aria-required="true"
                  aria-invalid={nameInvalid || undefined}
                  aria-describedby={nameInvalid ? ERR_ID : undefined}
                  value={v.name}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </div>
              <div>
                <label className={s.label} htmlFor="brief-email">
                  {L["form.common.email"]}
                </label>
                <input
                  id="brief-email"
                  className={s.input}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  maxLength={200}
                  aria-required="true"
                  aria-invalid={emailInvalid || undefined}
                  aria-describedby={emailInvalid ? ERR_ID : undefined}
                  value={v.email}
                  onChange={(e) => update({ email: e.target.value })}
                />
              </div>
            </div>
            <label className={s.label} htmlFor="brief-company" style={{ marginTop: 16 }}>
              {L["form.contact.company"]}
            </label>
            <input
              id="brief-company"
              className={s.input}
              type="text"
              autoComplete="organization"
              maxLength={160}
              value={v.company}
              onChange={(e) => update({ company: e.target.value })}
            />
            <label className={s.label} htmlFor="brief-message" style={{ marginTop: 16 }}>
              {L["form.contact.message"]}
            </label>
            <textarea id="brief-message" className={s.input} maxLength={4000} value={v.message} onChange={(e) => update({ message: e.target.value })} />
          </div>
        ) : null}

        {step === 5 ? (
          <div className="swap">
            <h2 id={HEADING_ID} ref={headingRef} tabIndex={-1} className={s.stq}>
              {L["form.contact.step.review"]}
            </h2>
            <dl className={s.summary}>
              {summary.map(([label, value, n]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                  <button type="button" className={s.edit} onClick={() => go(n)} aria-label={`${L["form.common.edit"]} ${label.toLowerCase()}`}>
                    {L["form.common.edit"]}
                  </button>
                </div>
              ))}
            </dl>
            <div className={s.consent}>
              <input
                id="brief-consent"
                type="checkbox"
                name="consent"
                value="on"
                checked={consent}
                aria-invalid={(!!error && !consent) || undefined}
                aria-describedby={error && !consent ? ERR_ID : undefined}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  setError(null);
                }}
              />
              <label htmlFor="brief-consent">
                <ConsentLabel before={L["form.contact.consent_before"]} link={L["form.contact.privacy_link"]} after={L["form.contact.consent_after"]} />
              </label>
            </div>
            <div className={s.consent} style={{ borderTop: 0, paddingTop: 0, marginTop: 14 }}>
              <input id="brief-updates" type="checkbox" name="updates" value="on" />
              <label htmlFor="brief-updates">{L["form.contact.opt_in"]}</label>
            </div>
          </div>
        ) : null}

        {/* Answers, carried by every step so the final submit sends the whole brief. */}
        <input type="hidden" name="type" value={v.type} />
        {v.scope.map((x) => (
          <input key={x} type="hidden" name="scope" value={x} />
        ))}
        <input type="hidden" name="budget" value={v.budget} />
        <input type="hidden" name="timeline" value={v.timeline} />
        <input type="hidden" name="deadline" value={v.deadline} />
        <input type="hidden" name="name" value={v.name} />
        <input type="hidden" name="email" value={v.email} />
        <input type="hidden" name="company" value={v.company} />
        <input type="hidden" name="message" value={v.message} />
        <Honeypot />

        {error ? (
          <p id={ERR_ID} className={s.error} role="alert">
            <ErrorIcon />
            {error.message}
          </p>
        ) : null}

        {step === STEP_COUNT && serverError ? (
          <div ref={serverErrRef} tabIndex={-1} className={s.error} role="alert">
            <ErrorIcon />
            <div>
              {serverError.message ?? L["form.common.err.generic"]}
              {serverError.fieldErrors ? (
                <ul>
                  {Object.entries(serverError.fieldErrors).map(([field, msg]) => (
                    <li key={field}>{msg}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        ) : null}

        <div style={{ marginTop: 24 }}>
          <Turnstile />
        </div>

        <div className={s.foot}>
          {step > 1 ? (
            <button type="button" className="btn bs" onClick={() => go(step - 1)}>
              <BackIcon />
              {L["form.common.back"]}
            </button>
          ) : null}
          <span className={s.note}>{fmt(L["form.contact.step_counter"], { n: step, total: STEP_COUNT })}</span>
          <button type="submit" className="btn bp" disabled={pending}>
            {step < STEP_COUNT ? L["form.common.continue"] : pending ? L["form.contact.sending"] : L["form.contact.submit"]}
          </button>
        </div>
      </form>
    </div>
  );
}

/** The consent sentence: before, the privacy link, after (Admin → Texts). No link text: no link. */
function ConsentLabel({ before, link, after }: { before: string; link: string; after: string }) {
  if (!link) return <>{`${before}${after}`}</>;
  const [lead, tail] = linkGaps(before, after);
  return (
    <>
      {lead}
      <Link href="/privacy">{link}</Link>
      {tail}
    </>
  );
}

/** `text` with its first `marker` swapped for `wrap(marker)` (a link, bold); no marker: the text alone. */
function around(text: string, marker: string, wrap: (m: string) => ReactNode): ReactNode {
  const i = text.indexOf(marker);
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      {wrap(marker)}
      {text.slice(i + marker.length)}
    </>
  );
}

function ErrorIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ flex: "none", marginTop: 1 }}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6M12 16.5v.5" />
    </svg>
  );
}
