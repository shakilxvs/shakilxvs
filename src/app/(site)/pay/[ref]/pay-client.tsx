"use client";

import { useRouter } from "next/navigation";
import { useActionState, useId, useRef, useState, type FormEvent } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { keepFieldsSubmit } from "@/components/forms/keep-fields";
import { Turnstile } from "@/components/forms/turnstile";
import { unlockInvoice, type UnlockState } from "@/modules/payments/public-actions";
import type { ProofResponse } from "@/modules/payments/public-schema";
import { fmt } from "@/modules/site/strings";
import s from "../pay.module.css";
import { PAY_LABEL_DEFAULTS, type PayLabels } from "./pay-labels";

export type ShownMethod = {
  key: string;
  label: string;
  steps: string[];
  fields: { label: string; value: string }[];
  note: string;
  warning: string;
  txLabel: string;
};

function CopyButton({ value, label, L }: { value: string; label: string; L: PayLabels }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={s.copy}
      aria-label={fmt(L["pay.copy_aria"], { label })}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          window.prompt(fmt(L["pay.copy_prompt"], { label }), value);
        }
      }}
    >
      <span aria-live="polite">{done ? L["pay.copied"] : L["pay.copy"]}</span>
    </button>
  );
}

/** Method tabs: steps, copyable details and notes for the picked method. Labels from Admin → Texts. */
export function MethodTabs({ methods, labels: L = PAY_LABEL_DEFAULTS }: { methods: ShownMethod[]; labels?: PayLabels }) {
  const [on, setOn] = useState(methods[0]?.key ?? "");
  const base = useId();
  const m = methods.find((x) => x.key === on) ?? methods[0];
  if (!m) return null;
  return (
    <div>
      <div className={`seg ${s.tabs}`} role="tablist" aria-label={L["pay.methods_aria"]}>
        {methods.map((x) => (
          <button
            key={x.key}
            type="button"
            role="tab"
            id={`${base}-${x.key}`}
            className="sg"
            aria-selected={x.key === m.key}
            aria-controls={`${base}-panel`}
            onClick={() => setOn(x.key)}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div id={`${base}-panel`} role="tabpanel" aria-labelledby={`${base}-${m.key}`} className={s.method}>
        {m.warning ? <p className={s.warn}>{m.warning}</p> : null}
        {m.steps.length ? (
          <ol>
            {m.steps.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ol>
        ) : null}
        {m.fields.length ? (
          <dl className={s.details} aria-label={L["pay.details_aria"]}>
            {m.fields.map((f, i) => (
              <div key={i} className={s.detail}>
                <dt>{f.label}</dt>
                <dd>
                  <span>{f.value}</span>
                  <CopyButton value={f.value} label={f.label} L={L} />
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {m.note ? <p className={s.note}>{m.note}</p> : null}
      </div>
    </div>
  );
}

function FieldError({ id, msg }: { id: string; msg?: string }) {
  return msg ? (
    <p id={id} className={s.error}>
      {msg}
    </p>
  ) : null;
}

/** The proof form. Posts multipart to /api/pay/<ref>/proof and refreshes the page on success. Labels from Admin → Texts. */
export function ProofForm({
  refCode,
  methods,
  amount,
  currency,
  today,
  labels: L = PAY_LABEL_DEFAULTS,
}: {
  refCode: string;
  methods: ShownMethod[];
  amount: string;
  currency: string;
  today: string;
  labels?: PayLabels;
}) {
  const router = useRouter();
  const id = useId();
  const [method, setMethod] = useState(methods[0]?.key ?? "");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fileName, setFileName] = useState("");
  const banner = useRef<HTMLDivElement>(null);
  const m = methods.find((x) => x.key === method) ?? methods[0];

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setMessage("");
    setErrors({});
    try {
      const res = await fetch(`/api/pay/${refCode}/proof`, { method: "POST", body: new FormData(e.currentTarget) });
      const body = (await res.json().catch(() => null)) as ProofResponse | null;
      if (body?.ok) {
        router.refresh();
        return;
      }
      setMessage(body?.message ?? L["form.common.err.generic"]);
      setErrors(body && !body.ok ? (body.fieldErrors ?? {}) : {});
    } catch {
      setMessage(L["pay.proof.err.network"]);
    } finally {
      setPending(false);
      requestAnimationFrame(() => banner.current?.focus());
    }
  }

  const attrs = (name: string) => ({
    id: `${id}-${name}`,
    name,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${id}-${name}-err` : undefined,
  });

  return (
    <form className={s.form} onSubmit={onSubmit} noValidate encType="multipart/form-data" aria-label={L["pay.proof.aria"]}>
      <div ref={banner} tabIndex={-1} role="alert" style={{ outline: "none" }}>
        {message ? <p className={s.error}>{message}</p> : null}
      </div>
      <div className="field">
        <label htmlFor={`${id}-method`}>{L["pay.proof.method"]}</label>
        <select {...attrs("method")} className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
          {methods.map((x) => (
            <option key={x.key} value={x.key}>
              {x.label}
            </option>
          ))}
        </select>
        <FieldError id={`${id}-method-err`} msg={errors.method} />
      </div>
      <div className={s.row}>
        <div className="field">
          <label htmlFor={`${id}-amount`}>{fmt(L["pay.proof.amount"], { currency })}</label>
          <input {...attrs("amount")} className="input" inputMode="decimal" defaultValue={amount} maxLength={20} required />
          <FieldError id={`${id}-amount-err`} msg={errors.amount} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-sentOn`}>{L["pay.proof.sent_on"]}</label>
          <input {...attrs("sentOn")} className="input" type="date" defaultValue={today} max={today} required />
          <FieldError id={`${id}-sentOn-err`} msg={errors.sentOn} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-transactionId`}>{m?.txLabel || L["pay.proof.tx"]}</label>
        <input {...attrs("transactionId")} className="input" maxLength={120} autoComplete="off" required />
        <span className={s.hint}>{L["pay.proof.tx_hint"]}</span>
        <FieldError id={`${id}-transactionId-err`} msg={errors.transactionId} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-payerName`}>
          {L["pay.proof.payer"]} <span className={s.hint}>{L["pay.proof.payer_hint"]}</span>
        </label>
        <input {...attrs("payerName")} className="input" maxLength={120} autoComplete="name" />
      </div>
      <div className={`field ${s.file}`}>
        <label htmlFor={`${id}-file`}>{L["pay.proof.file"]}</label>
        <span className={s.hint}>{L["pay.proof.file_hint"]}</span>
        <input {...attrs("file")} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" required onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
        {fileName ? <span className={s.hint}>{fmt(L["pay.proof.file_selected"], { name: fileName })}</span> : null}
        <FieldError id={`${id}-file-err`} msg={errors.file} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-note`}>
          {L["pay.proof.note"]} <span className={s.hint}>{L["pay.proof.optional"]}</span>
        </label>
        <textarea {...attrs("note")} className="input" rows={3} maxLength={1000} style={{ paddingTop: 12, minHeight: 96 }} />
        <FieldError id={`${id}-note-err`} msg={errors.note} />
      </div>
      <Honeypot />
      <Turnstile />
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? L["form.common.sending"] : L["pay.proof.submit"]}
      </button>
      <p className={s.hint} style={{ margin: 0 }}>
        {L["pay.proof.footer"]}
      </p>
    </form>
  );
}

const IDLE: UnlockState = { status: "idle" };

/** Email check for invoices that ask for it. Labels from Admin → Texts. */
export function UnlockForm({ refCode, labels: L = PAY_LABEL_DEFAULTS }: { refCode: string; labels?: PayLabels }) {
  const [state, action, pending] = useActionState(unlockInvoice, IDLE);
  const id = useId();
  return (
    <form onSubmit={keepFieldsSubmit(action, pending)} className={s.form} aria-label={L["pay.unlock.aria"]}>
      <input type="hidden" name="ref" value={refCode} />
      <div className="field">
        <label htmlFor={id}>{L["pay.unlock.email"]}</label>
        <input
          id={id}
          className="input"
          type="email"
          name="email"
          autoComplete="email"
          required
          maxLength={200}
          aria-invalid={state.status === "error" ? true : undefined}
          aria-describedby={state.status === "error" ? `${id}-err` : undefined}
        />
        {state.status === "error" ? (
          <p id={`${id}-err`} className={s.error} role="alert">
            {state.message}
          </p>
        ) : null}
      </div>
      <Honeypot />
      <Turnstile />
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? L["pay.unlock.checking"] : L["pay.unlock.submit"]}
      </button>
    </form>
  );
}

export function PrintButton({ label = PAY_LABEL_DEFAULTS["pay.print"] }: { label?: string }) {
  return (
    <button type="button" className="btn bs" onClick={() => window.print()}>
      {label}
    </button>
  );
}
