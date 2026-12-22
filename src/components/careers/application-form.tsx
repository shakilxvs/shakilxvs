"use client";

import Link from "next/link";
import {
  useActionState,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { keepFieldsSubmit } from "@/components/forms/keep-fields";
import { Turnstile } from "@/components/forms/turnstile";
import { INITIAL_FORM_STATE, type FormState } from "@/modules/forms";
import {
  YES_NO,
  addressParts,
  choiceLook,
  dateLimit,
  moneyCurrencies,
  moneyPeriods,
  requiredAddressParts,
  fieldName,
  fieldWidth,
  fileAccept,
  fileFormats,
  fileMaxCount,
  fileMaxMb,
  fileTypesLabel,
  ratingRange,
  visibleFields,
  type FormFieldDef,
  type UploadRef,
} from "@/modules/recruitment/form-schema";
import { linkGaps, t } from "@/modules/site/strings";
import s from "@/app/(site)/careers/careers.module.css";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;
/** The page's Texts (`apply.*`); a missing key falls back to its built-in default. */
type Labels = Partial<Record<string, string>>;
type L = (key: string, vars?: Record<string, string | number>) => string;

const Optional = ({ l }: { l: L }) => (
  <span className={s.opt}> {l("apply.optional")}</span>
);

const noop: Action = async () => INITIAL_FORM_STATE;

/** Picked values per question key, read from the live form (for "show only when..."). */
function readAnswers(form: HTMLFormElement | null): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!form) return out;
  const fd = new FormData(form);
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("f_") || typeof v !== "string" || !v.trim()) continue;
    (out[k.slice(2)] ??= []).push(v.trim());
  }
  return out;
}

/**
 * Role application form, rendered from the role's questions. Fixed name and email first,
 * the privacy consent last. Questions with a condition appear only when it is met (the
 * server checks the same rule). Files go straight to Cloudinary as private uploads; only
 * the signed result is posted with the form. The server re-checks everything.
 *
 * `preview` renders the same form for the admin builder: nothing is uploaded or sent.
 */
export function ApplicationForm({
  action,
  fields,
  role,
  uploads,
  labels = {},
  preview = false,
}: {
  action?: Action;
  fields: FormFieldDef[];
  role: string;
  uploads: boolean;
  labels?: Labels;
  preview?: boolean;
}) {
  const l: L = (key, vars) => t(labels, key, vars);
  const [state, formAction, pending] = useActionState(
    action ?? noop,
    INITIAL_FORM_STATE,
  );
  const [busy, setBusy] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);
  const sent = state.status === "success" && !preview;
  useEffect(() => {
    if (sent) sentRef.current?.focus();
  }, [sent]);
  // Questions can change under the preview while it is open; re-read what is picked.
  useEffect(() => setAnswers(readAnswers(formRef.current)), [fields]);
  const onBusy = useCallback((d: number) => setBusy((n) => n + d), []);
  // A control that changes answers without a change event (a multi-select tag removed) re-reads them.
  const onAnswer = useCallback(() => setAnswers(readAnswers(formRef.current)), []);

  const fe = preview ? {} : (state.fieldErrors ?? {});
  const shown = new Set(
    visibleFields(fields, (k) => answers[k] ?? []).map((f) => f.key),
  );

  if (sent) {
    return (
      <div className={s.sent} role="status">
        <span className="pill p-ok">{l("apply.success.pill")}</span>
        <h2
          ref={sentRef}
          tabIndex={-1}
          className="h2"
          style={{ fontSize: "clamp(32px, 3.4vw, 48px)" }}
        >
          {l("apply.success.title")}
        </h2>
        <p className="lead" style={{ margin: 0 }}>
          {l("apply.success.body", { role })}
        </p>
        {state.ref && state.ref !== "OK" ? (
          <p style={{ margin: 0, color: "var(--ink2)" }}>
            {l("apply.success.reference", { ref: state.ref })}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    // The wrapper is a size container: the form goes to one column when it is narrow (a phone, or
    // the builder's phone preview), whatever the window width.
    <div className={s.fmBox}>
      <form
        ref={formRef}
        className={s.fm}
        onSubmit={
          preview
            ? (e) => e.preventDefault()
            : keepFieldsSubmit(formAction, pending)
        }
        onChange={() => setAnswers(readAnswers(formRef.current))}
        aria-label={l("apply.form_aria", { role })}
        noValidate
      >
        {preview ? null : <Honeypot />}
        <Text
          name="name"
          label={l("apply.name")}
          autoComplete="name"
          required
          error={fe.name}
          l={l}
        />
        <Text
          name="email"
          label={l("apply.email")}
          type="email"
          autoComplete="email"
          required
          error={fe.email}
          l={l}
        />
        {fields.map((f) => (
          <Question
            key={f.key}
            f={f}
            hidden={!shown.has(f.key)}
            error={fe[fieldName(f.key)]}
            uploads={uploads}
            preview={preview}
            onBusy={onBusy}
            onAnswer={onAnswer}
            l={l}
          />
        ))}
        <div className={s.full}>
          <label className={s.consent}>
            <input
              type="checkbox"
              name="consent"
              aria-invalid={fe.consent ? true : undefined}
              aria-describedby={fe.consent ? "ap-consent-err" : undefined}
            />
            <span>
              <ConsentText before={l("apply.consent")} link={l("apply.privacy_link")} after={l("apply.consent_after")} />
            </span>
          </label>
          {fe.consent ? (
            <p id="ap-consent-err" className={s.err}>
              {fe.consent}
            </p>
          ) : null}
        </div>
        {preview ? null : (
          <div className={s.full}>
            <Turnstile />
          </div>
        )}
        <div className={`${s.full} ${s.actions}`}>
          <button
            type="submit"
            className="btn bp"
            aria-disabled={preview || pending || busy > 0}
            disabled={preview || pending || busy > 0}
          >
            {pending
              ? l("apply.sending")
              : busy > 0
                ? l("apply.uploading")
                : l("apply.submit")}
          </button>
          <span
            aria-live="polite"
            style={{
              color: state.status === "error" ? "var(--danger)" : "var(--ink2)",
            }}
          >
            {preview
              ? "Preview: nothing is sent."
              : state.status === "error" && state.message
                ? state.message
                : ""}
          </span>
        </div>
      </form>
    </div>
  );
}

/** Header (label and help), control and footer (error): three rows the grid lines up across a pair. */
/** The consent sentence around its privacy link (Texts → Apply page); no link text, no link. */
function ConsentText({ before, link, after }: { before: string; link: string; after: string }) {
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

function Shell({
  width,
  hidden,
  head,
  children,
  foot,
  group,
  labelledBy,
  describedBy,
  invalid,
}: {
  width: "full" | "half";
  hidden?: boolean;
  head: React.ReactNode;
  children: React.ReactNode;
  foot: React.ReactNode;
  group?: "group" | "radiogroup";
  labelledBy?: string;
  describedBy?: string;
  invalid?: boolean;
}) {
  return (
    <div
      className={`${s.q} ${width === "full" ? s.full : ""}`}
      hidden={hidden}
      role={group}
      aria-labelledby={group ? labelledBy : undefined}
      aria-describedby={group ? describedBy : undefined}
      aria-invalid={group && invalid ? true : undefined}
    >
      <div className={s.qh}>{head}</div>
      <div className={s.qc}>{children}</div>
      <div className={s.qf}>{foot}</div>
    </div>
  );
}

function Text({
  name,
  label,
  type = "text",
  required,
  error,
  autoComplete,
  l,
}: {
  l: L;
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  error?: string;
  autoComplete?: string;
}) {
  const id = useId();
  return (
    <Shell
      width="half"
      head={
        <label htmlFor={id} className={s.label}>
          {label}
          {required ? null : <Optional l={l} />}
        </label>
      }
      foot={
        error ? (
          <p id={`${id}-e`} className={s.err}>
            {error}
          </p>
        ) : null
      }
    >
      <input
        id={id}
        name={name}
        type={type}
        className={`input ${s.input}`}
        autoComplete={autoComplete}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-e` : undefined}
      />
    </Shell>
  );
}

const INPUT_TYPES = {
  text: "text",
  email: "email",
  phone: "tel",
  url: "url",
  number: "number",
  date: "date",
} as const;
const AUTOCOMPLETE: Partial<Record<FormFieldDef["type"], string>> = {
  phone: "tel",
  email: "email",
  url: "url",
};

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const noSubscribe = () => () => {};
/** The applicant's today (YYYY-MM-DD, local) in the browser; none on the server, whose page may be cached. */
const useToday = (): string | undefined => useSyncExternalStore(noSubscribe, localToday, () => undefined);

/** A date limit for the picker: a set date at once, "today" only on the client. */
const dateAttr = (v: string | undefined, today: string | undefined) => (v === "today" ? today : dateLimit(v));

const ADDRESS_AUTOCOMPLETE = {
  street: "street-address",
  city: "address-level2",
  region: "address-level1",
  postcode: "postal-code",
  country: "country-name",
} as const;

function Question({
  f,
  hidden,
  error,
  uploads,
  preview,
  onBusy,
  onAnswer,
  l,
}: {
  f: FormFieldDef;
  hidden: boolean;
  error?: string;
  uploads: boolean;
  preview: boolean;
  onBusy: (d: number) => void;
  onAnswer: () => void;
  l: L;
}) {
  const id = useId();
  const today = useToday();
  const name = fieldName(f.key);
  const width = fieldWidth(f);
  const c = f.config ?? {};
  const optional = f.required ? null : <Optional l={l} />;
  const describedBy =
    [f.help ? `${id}-h` : "", error ? `${id}-e` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  const help = f.help ? (
    <span id={`${id}-h`} className={s.help}>
      {f.help}
    </span>
  ) : null;
  const err = error ? (
    <p id={`${id}-e`} className={s.err}>
      {error}
    </p>
  ) : null;
  const common = {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    "aria-required": f.required || undefined,
  };
  const label = (
    <label htmlFor={id} className={s.label}>
      {f.label}
      {optional}
    </label>
  );
  const fewest = (c.minChoices ?? 0) > 1 ? c.minChoices! : 0;
  const choiceHint =
    f.type === "multiselect" && (c.maxChoices || fewest) ? (
      <span className={s.opt}>
        {" "}
        {c.maxChoices && fewest
          ? l("apply.range_choices", { min: fewest, max: c.maxChoices })
          : c.maxChoices
            ? l("apply.max_choices", { n: c.maxChoices })
            : l("apply.min_choices", { n: fewest })}
      </span>
    ) : null;
  const groupLabel = (
    <span id={`${id}-l`} className={s.label}>
      {f.label}
      {optional}
      {choiceHint}
    </span>
  );

  switch (f.type) {
    case "section":
      return (
        <div className={`${s.full} ${s.section}`} hidden={hidden}>
          <h2 className={s.sectionH}>{f.label}</h2>
          {f.help ? <p className={s.sectionP}>{f.help}</p> : null}
        </div>
      );
    case "note":
      return (
        <div className={`${s.full} ${s.note}`} hidden={hidden}>
          <p className={s.noteP}>{f.help}</p>
        </div>
      );
    case "address": {
      const parts = addressParts(c);
      const must = f.required ? requiredAddressParts(c) : [];
      return (
        <Shell
          width="full"
          hidden={hidden}
          group="group"
          labelledBy={`${id}-l`}
          describedBy={describedBy}
          invalid={Boolean(error)}
          head={
            <>
              {groupLabel}
              {help}
            </>
          }
          foot={err}
        >
          <div className={s.addr}>
            {parts.map((p) => (
              <div key={p} className={`${s.part} ${p === "street" ? s.partWide : ""}`}>
                <label htmlFor={`${id}-${p}`} className={s.partLabel}>
                  {l(`apply.address.${p}`)}
                  {f.required && !must.includes(p) ? <Optional l={l} /> : null}
                </label>
                <input
                  id={`${id}-${p}`}
                  name={`${name}.${p}`}
                  className={`input ${s.input}`}
                  autoComplete={ADDRESS_AUTOCOMPLETE[p]}
                  maxLength={p === "postcode" ? 20 : 120}
                  aria-required={must.includes(p) || undefined}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy}
                />
              </div>
            ))}
          </div>
        </Shell>
      );
    }
    case "money": {
      const currencies = moneyCurrencies(c);
      const periods = moneyPeriods(c);
      return (
        <Shell
          width={width}
          hidden={hidden}
          group="group"
          labelledBy={`${id}-l`}
          describedBy={describedBy}
          invalid={Boolean(error)}
          head={
            <>
              {groupLabel}
              {help}
            </>
          }
          foot={err}
        >
          <div className={s.money}>
            {currencies.length === 1 ? (
              <>
                <input type="hidden" name={`${name}.currency`} value={currencies[0]} />
                <span className={s.affix} aria-hidden="true">
                  {currencies[0]}
                </span>
              </>
            ) : null}
            <input
              id={id}
              name={`${name}.amount`}
              type="text"
              inputMode="decimal"
              className={`input ${s.input} ${s.amount}`}
              aria-label={currencies.length === 1 ? `${l("apply.money.amount")} (${currencies[0]})` : l("apply.money.amount")}
              placeholder={c.placeholder || undefined}
              maxLength={20}
              {...common}
            />
            {currencies.length > 1 ? (
              <select name={`${name}.currency`} className={`input ${s.input} ${s.select} ${s.moneySel}`} aria-label={l("apply.money.currency")} defaultValue={currencies[0]}>
                {currencies.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            ) : null}
            {periods.length > 1 ? (
              <select name={`${name}.period`} className={`input ${s.input} ${s.select} ${s.moneySel}`} aria-label={l("apply.money.period")} defaultValue={periods[0]}>
                {periods.map((x) => (
                  <option key={x} value={x}>
                    {l(`apply.period.${x}`)}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input type="hidden" name={`${name}.period`} value={periods[0]} />
                <span className={s.affix}>{l(`apply.period.${periods[0]}`)}</span>
              </>
            )}
          </div>
        </Shell>
      );
    }
    case "text":
    case "email":
    case "phone":
    case "url":
    case "number":
    case "date":
      return (
        <Shell
          width={width}
          hidden={hidden}
          head={
            <>
              {label}
              {help}
            </>
          }
          foot={err}
        >
          <input
            id={id}
            name={name}
            type={INPUT_TYPES[f.type]}
            className={`input ${s.input}`}
            autoComplete={AUTOCOMPLETE[f.type]}
            inputMode={
              f.type === "url"
                ? "url"
                : f.type === "phone"
                  ? "tel"
                  : f.type === "number"
                    ? "decimal"
                    : undefined
            }
            maxLength={f.type === "text" ? (c.maxLength ?? 300) : undefined}
            minLength={f.type === "text" ? c.minLength : undefined}
            min={f.type === "number" ? c.min : f.type === "date" ? dateAttr(c.minDate, today) : undefined}
            max={f.type === "number" ? c.max : f.type === "date" ? dateAttr(c.maxDate, today) : undefined}
            placeholder={
              c.placeholder || (f.type === "url" ? "https://" : undefined)
            }
            {...common}
          />
        </Shell>
      );
    case "textarea":
      return (
        <Shell
          width="full"
          hidden={hidden}
          head={
            <>
              {label}
              {help}
            </>
          }
          foot={err}
        >
          <textarea
            id={id}
            name={name}
            className={`input ${s.input}`}
            maxLength={c.maxLength ?? 4000}
            minLength={c.minLength}
            placeholder={c.placeholder || undefined}
            {...common}
          />
        </Shell>
      );
    case "dropdown":
      return (
        <Shell
          width={width}
          hidden={hidden}
          head={
            <>
              {label}
              {help}
            </>
          }
          foot={err}
        >
          <select
            id={id}
            name={name}
            className={`input ${s.input} ${s.select}`}
            defaultValue=""
            {...common}
          >
            <option value="">{c.placeholder || l("apply.choose")}</option>
            {f.options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </Shell>
      );
    case "select":
    case "multiselect":
    case "yesno": {
      const multi = f.type === "multiselect";
      const look = f.type === "yesno" ? "buttons" : choiceLook(f);
      if (multi && look === "dropdown") {
        return (
          <Shell
            width={width}
            hidden={hidden}
            head={
              <>
                <label htmlFor={id} className={s.label}>
                  {f.label}
                  {optional}
                  {choiceHint}
                </label>
                {help}
              </>
            }
            foot={err}
          >
            <MultiPick id={id} name={name} options={f.options} max={c.maxChoices} placeholder={c.placeholder} common={common} onAnswer={onAnswer} l={l} />
          </Shell>
        );
      }
      const choices =
        f.type === "yesno"
          ? YES_NO.map((v) => ({
              value: v,
              text: l(v === "Yes" ? "apply.yes" : "apply.no"),
            }))
          : f.options.map((o) => ({ value: o, text: o }));
      return (
        <Shell
          width={width}
          hidden={hidden}
          group={multi ? "group" : "radiogroup"}
          labelledBy={`${id}-l`}
          describedBy={describedBy}
          invalid={Boolean(error)}
          head={
            <>
              {groupLabel}
              {help}
            </>
          }
          foot={err}
        >
          {look === "list" ? (
            <div className={s.list}>
              {choices.map((o) => (
                <label key={o.value} className={s.listItem}>
                  <input type={multi ? "checkbox" : "radio"} name={name} value={o.value} />
                  <span>{o.text}</span>
                </label>
              ))}
            </div>
          ) : (
            <div className={s.chips}>
              {choices.map((o) => (
                <label key={o.value} className={s.chip}>
                  <input type={multi ? "checkbox" : "radio"} name={name} value={o.value} />
                  {o.text}
                </label>
              ))}
            </div>
          )}
        </Shell>
      );
    }
    case "rating": {
      const { min, max } = ratingRange(c);
      const steps = Array.from({ length: max - min + 1 }, (_, i) => min + i);
      return (
        <Shell
          width={width}
          hidden={hidden}
          group="radiogroup"
          labelledBy={`${id}-l`}
          describedBy={describedBy}
          invalid={Boolean(error)}
          head={
            <>
              {groupLabel}
              {help}
            </>
          }
          foot={err}
        >
          <div className={s.scale}>
            <div
              className={s.steps}
              style={{
                gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
              }}
            >
              {steps.map((n) => (
                <label key={n} className={s.step}>
                  <input
                    type="radio"
                    name={name}
                    value={String(n)}
                    aria-label={String(n)}
                  />
                  <span aria-hidden="true">{n}</span>
                </label>
              ))}
            </div>
            {c.lowLabel || c.highLabel ? (
              <div className={s.ends} aria-hidden="true">
                <span>{c.lowLabel}</span>
                <span>{c.highLabel}</span>
              </div>
            ) : null}
          </div>
        </Shell>
      );
    }
    case "consent":
      return (
        <Shell
          width={width}
          hidden={hidden}
          head={null}
          foot={
            <>
              {help}
              {err}
            </>
          }
        >
          <label className={s.consent}>
            <input type="checkbox" name={name} {...common} />
            <span>
              {f.label}
              {optional}
            </span>
          </label>
        </Shell>
      );
    case "file":
      return (
        <Shell
          width="full"
          hidden={hidden}
          head={
            <>
              {label}
              {help}
            </>
          }
          foot={err}
        >
          <FileDrop
            f={f}
            id={id}
            name={name}
            describedBy={describedBy}
            uploads={uploads}
            preview={preview}
            onBusy={onBusy}
            l={l}
          />
        </Shell>
      );
  }
}

/**
 * Several picks from a long list: a dropdown adds a pick, and each pick shows as a tag with a
 * remove button. Picks post as plain inputs, so conditions and the server read them like checkboxes.
 */
function MultiPick({
  id,
  name,
  options,
  max,
  placeholder,
  common,
  onAnswer,
  l,
}: {
  id: string;
  name: string;
  options: string[];
  max?: number;
  placeholder?: string;
  common: Record<string, unknown>;
  onAnswer: () => void;
  l: L;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const select = useRef<HTMLSelectElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    onAnswer();
  }, [picked, onAnswer]);
  const left = options.filter((o) => !picked.includes(o));
  const full = Boolean(max && picked.length >= max);
  return (
    <div className={s.multi}>
      {picked.length ? (
        <ul className={s.tags} aria-label={`${picked.length} picked`}>
          {picked.map((o) => (
            <li key={o} className={s.tag}>
              <input type="hidden" name={name} value={o} />
              <span>{o}</span>
              <button
                type="button"
                className={s.tagX}
                aria-label={l("apply.remove_option", { option: o })}
                onClick={() => {
                  setPicked((p) => p.filter((x) => x !== o));
                  select.current?.focus();
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <select
        ref={select}
        id={id}
        className={`input ${s.input} ${s.select}`}
        value=""
        disabled={!left.length || full}
        onChange={(e) => {
          const v = e.target.value;
          if (v) setPicked((p) => [...p, v]);
        }}
        {...common}
      >
        <option value="">{picked.length ? l("apply.add_another") : placeholder || l("apply.add_option")}</option>
        {left.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Reads the first bytes to confirm the file is what its name says. */
async function sniff(file: File, ext: string): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const hex = Array.from(head.slice(0, 8), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  const ascii = String.fromCharCode(...head.slice(0, 8));
  if (ext === "pdf") return ascii.startsWith("%PDF");
  if (["docx", "pptx", "xlsx", "zip"].includes(ext))
    return hex.startsWith("504b0304");
  if (["doc", "ppt", "xls"].includes(ext)) return hex.startsWith("d0cf11e0");
  if (ext === "jpg" || ext === "jpeg") return hex.startsWith("ffd8ff");
  if (ext === "png") return hex.startsWith("89504e47");
  if (ext === "webp") return ascii.startsWith("RIFF");
  if (ext === "csv" || ext === "txt") return !head.includes(0);
  return false;
}

const fmtSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

type Item = {
  uid: string;
  name: string;
  size: number;
  state: "uploading" | "done" | "error";
  progress: number;
  message?: string;
  ref?: UploadRef;
};

/** Uploads one file to Cloudinary with progress. Resolves with Cloudinary's JSON reply. */
function postWithProgress(
  url: string,
  body: FormData,
  onProgress: (p: number) => void,
) {
  return new Promise<{ ok: boolean; json: Record<string, unknown> }>(
    (resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded / e.total);
      };
      xhr.onload = () => {
        let json: Record<string, unknown> = {};
        try {
          json = JSON.parse(xhr.responseText) as Record<string, unknown>;
        } catch {
          // Non-JSON reply: treated as a failed upload below.
        }
        resolve({ ok: xhr.status >= 200 && xhr.status < 300, json });
      };
      xhr.onerror = () => reject(new Error("network"));
      xhr.send(body);
    },
  );
}

/**
 * Drop zone for a file question: drag files in or choose them, see each file's name, size and
 * progress, and remove one. Only finished uploads are posted (as signed references).
 */
function FileDrop({
  f,
  id,
  name,
  describedBy,
  uploads,
  preview,
  onBusy,
  l,
}: {
  l: L;
  f: FormFieldDef;
  id: string;
  name: string;
  describedBy?: string;
  uploads: boolean;
  preview: boolean;
  onBusy: (d: number) => void;
}) {
  const formats = fileFormats(f.config);
  const kinds = fileTypesLabel(f.config, l);
  const maxMb = fileMaxMb(f.config);
  const most = fileMaxCount(f.config);
  const [items, setItems] = useState<Item[]>([]);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [said, setSaid] = useState("");
  const patch = (uid: string, p: Partial<Item>) => {
    setItems((list) =>
      list.map((x) => {
        if (x.uid !== uid) return x;
        if (p.state === "done") setSaid(`${x.name}: ${l("apply.file.done")}`);
        if (p.state === "error")
          setSaid(`${x.name}: ${p.message ?? l("apply.file.failed")}`);
        return { ...x, ...p };
      }),
    );
  };

  async function upload(file: File, uid: string) {
    const ext = (file.name.split(".").pop() ?? "").toLowerCase();
    if (!formats.includes(ext))
      return patch(uid, {
        state: "error",
        message: l("apply.file.wrong_type", { kinds }),
      });
    if (file.size > maxMb * 1024 * 1024)
      return patch(uid, {
        state: "error",
        message: l("apply.file.too_big", { mb: maxMb }),
      });
    if (!(await sniff(file, ext)))
      return patch(uid, { state: "error", message: l("apply.file.mismatch") });
    if (preview) return patch(uid, { state: "done", progress: 1 });
    onBusy(1);
    try {
      const sig = await fetch("/api/careers/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ formats }),
      });
      const signed = (await sig.json().catch(() => ({}))) as {
        uploadUrl?: string;
        fields?: Record<string, string>;
        ticket?: string;
        error?: string;
      };
      if (!sig.ok || !signed.uploadUrl || !signed.fields || !signed.ticket)
        throw new Error(signed.error ?? l("apply.file.start_failed"));
      const body = new FormData();
      for (const [k, v] of Object.entries(signed.fields)) body.set(k, v);
      body.set("file", file);
      const res = await postWithProgress(signed.uploadUrl, body, (p) =>
        patch(uid, { progress: p }),
      ).catch(() => ({ ok: false, json: {} as Record<string, unknown> }));
      const r = res.json as {
        public_id?: string;
        version?: number;
        signature?: string;
        resource_type?: string;
        format?: string;
        bytes?: number;
      };
      if (!res.ok || !r.public_id || !r.version || !r.signature)
        throw new Error(l("apply.file.failed"));
      patch(uid, {
        state: "done",
        progress: 1,
        ref: {
          ticket: signed.ticket,
          publicId: r.public_id,
          version: r.version,
          signature: r.signature,
          resourceType: r.resource_type === "image" ? "image" : "raw",
          format: (r.format ?? ext).toLowerCase(),
          bytes: r.bytes ?? file.size,
          name: file.name.slice(0, 200),
        },
      });
    } catch (e) {
      patch(uid, {
        state: "error",
        message: (e as Error).message || l("apply.file.failed"),
      });
    } finally {
      onBusy(-1);
    }
  }

  function add(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    const fresh = (file: File): Item => ({
      uid: Math.random().toString(36).slice(2),
      name: file.name,
      size: file.size,
      state: "uploading",
      progress: 0,
    });
    // One file per question: a new choice replaces the old one.
    const kept = most === 1 ? [] : items.filter((x) => x.state !== "error");
    const take = list.slice(0, Math.max(0, most - kept.length));
    setNote(
      list.length > take.length ? l("apply.file.limit", { n: most }) : "",
    );
    const next = take.map(fresh);
    setItems([...kept, ...next]);
    next.forEach((x, i) => void upload(take[i], x.uid));
  }

  // Uploads switched off (no media storage configured): the drop zone stays, disabled, with the
  // reason in it, so the field doesn't look half-removed.
  if (!uploads && !preview)
    return (
      <div className={s.drop} data-off="" aria-disabled="true">
        <span className={s.help}>{l("apply.file.unavailable")}</span>
      </div>
    );

  const done = items.flatMap((x) => (x.ref ? [x.ref] : []));
  const full =
    most > 1 && items.filter((x) => x.state !== "error").length >= most;
  const hint =
    most > 1
      ? l("apply.file.hint_many", { n: most, kinds, mb: maxMb })
      : l("apply.file.hint", { kinds, mb: maxMb });

  return (
    <div className={s.files}>
      <label
        className={s.drop}
        data-over={over || undefined}
        data-full={full || undefined}
        onDragOver={(e) => {
          if (full) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!full) add(e.dataTransfer.files);
        }}
      >
        <input
          ref={input}
          id={id}
          type="file"
          className={s.fileInput}
          accept={fileAccept(f.config)}
          multiple={most > 1}
          disabled={full}
          aria-describedby={[describedBy, `${id}-hint`, note ? `${id}-st` : ""]
            .filter(Boolean)
            .join(" ")}
          aria-required={f.required || undefined}
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = "";
          }}
        />
        <svg className={s.dropIcon} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
        </svg>
        <span className={s.dropText}>
          {over ? (
            l("apply.file.release")
          ) : (
            <>
              {l(most > 1 ? "apply.file.drop_many" : "apply.file.drop")}{" "}
              <span className={s.pick}>
                {l(most > 1 ? "apply.file.choose_many" : "apply.file.choose")}
              </span>
            </>
          )}
        </span>
        <span id={`${id}-hint`} className={s.dropHint}>
          {hint}
        </span>
      </label>
      {items.length ? (
        <ul className={s.fileList}>
          {items.map((x) => (
            <li key={x.uid} className={s.fileRow} data-state={x.state}>
              <svg
                className={s.fileIcon}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M7 3h7l5 5v13H7zM14 3v5h5" />
              </svg>
              <span className={s.fileMeta}>
                <span className={s.fileName}>{x.name}</span>
                <span className={s.fileSub}>
                  {fmtSize(x.size)}
                  {" · "}
                  {x.state === "uploading"
                    ? `${l("apply.file.uploading")} ${Math.round(x.progress * 100)}%`
                    : x.state === "done"
                      ? l("apply.file.done")
                      : x.message}
                </span>
                {x.state === "uploading" ? (
                  <span className={s.bar} aria-hidden="true">
                    <span
                      style={{
                        transform: `scaleX(${Math.max(0.04, x.progress)})`,
                      }}
                    />
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                className={s.fileRemove}
                disabled={x.state === "uploading"}
                aria-label={`${l("apply.file.remove")} ${x.name}`}
                onClick={() => {
                  setItems((list) => list.filter((y) => y.uid !== x.uid));
                  setNote("");
                  input.current?.focus();
                }}
              >
                {l("apply.file.remove")}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input type="hidden" name={name} value={JSON.stringify(done)} />
      {note ? (
        <p id={`${id}-st`} className={s.help}>
          {note}
        </p>
      ) : null}
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
    </div>
  );
}
