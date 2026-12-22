"use client";

import { useRouter } from "next/navigation";
import { useActionState, useId, useRef, useState, type FormEvent } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { keepFieldsSubmit } from "@/components/forms/keep-fields";
import { Turnstile } from "@/components/forms/turnstile";
import { unlockInvoice, type UnlockState } from "@/modules/payments/public-actions";
import type { ProofResponse } from "@/modules/payments/public-schema";
import s from "../pay.module.css";

export type ShownMethod = {
  key: string;
  label: string;
  steps: string[];
  fields: { label: string; value: string }[];
  note: string;
  warning: string;
  txLabel: string;
};

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={s.copy}
      aria-label={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          window.prompt(`Copy ${label}:`, value);
        }
      }}
    >
      <span aria-live="polite">{done ? "Copied" : "Copy"}</span>
    </button>
  );
}

/** Method tabs: steps, copyable details and notes for the picked method. */
export function MethodTabs({ methods }: { methods: ShownMethod[] }) {
  const [on, setOn] = useState(methods[0]?.key ?? "");
  const base = useId();
  const m = methods.find((x) => x.key === on) ?? methods[0];
  if (!m) return null;
  return (
    <div>
      <div className={`seg ${s.tabs}`} role="tablist" aria-label="Payment methods">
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
          <dl className={s.details} aria-label="Payment details">
            {m.fields.map((f, i) => (
              <div key={i} className={s.detail}>
                <dt>{f.label}</dt>
                <dd>
                  <span>{f.value}</span>
                  <CopyButton value={f.value} label={f.label} />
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

/** The proof form. Posts multipart to /api/pay/<ref>/proof and refreshes the page on success. */
export function ProofForm({ refCode, methods, amount, currency, today }: { refCode: string; methods: ShownMethod[]; amount: string; currency: string; today: string }) {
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
      setMessage(body?.message ?? "Something went wrong. Please try again.");
      setErrors(body && !body.ok ? (body.fieldErrors ?? {}) : {});
    } catch {
      setMessage("We couldn't reach the server. Check your connection and try again.");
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
    <form className={s.form} onSubmit={onSubmit} noValidate encType="multipart/form-data" aria-label="Upload payment proof">
      <div ref={banner} tabIndex={-1} role="alert" style={{ outline: "none" }}>
        {message ? <p className={s.error}>{message}</p> : null}
      </div>
      <div className="field">
        <label htmlFor={`${id}-method`}>Sent with</label>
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
          <label htmlFor={`${id}-amount`}>Amount sent ({currency})</label>
          <input {...attrs("amount")} className="input" inputMode="decimal" defaultValue={amount} maxLength={20} required />
          <FieldError id={`${id}-amount-err`} msg={errors.amount} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-sentOn`}>Date sent</label>
          <input {...attrs("sentOn")} className="input" type="date" defaultValue={today} max={today} required />
          <FieldError id={`${id}-sentOn-err`} msg={errors.sentOn} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-transactionId`}>{m?.txLabel || "Transaction ID"}</label>
        <input {...attrs("transactionId")} className="input" maxLength={120} autoComplete="off" required />
        <span className={s.hint}>From your receipt or confirmation screen.</span>
        <FieldError id={`${id}-transactionId-err`} msg={errors.transactionId} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-payerName`}>
          Paid by <span className={s.hint}>(optional, if not you)</span>
        </label>
        <input {...attrs("payerName")} className="input" maxLength={120} autoComplete="name" />
      </div>
      <div className={`field ${s.file}`}>
        <label htmlFor={`${id}-file`}>Receipt or screenshot</label>
        <span className={s.hint}>PNG, JPG, WebP or PDF, up to 4 MB. Only we can see it.</span>
        <input {...attrs("file")} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" required onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
        {fileName ? <span className={s.hint}>Selected: {fileName}</span> : null}
        <FieldError id={`${id}-file-err`} msg={errors.file} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-note`}>
          Note <span className={s.hint}>(optional)</span>
        </label>
        <textarea {...attrs("note")} className="input" rows={3} maxLength={1000} style={{ paddingTop: 12, minHeight: 96 }} />
        <FieldError id={`${id}-note-err`} msg={errors.note} />
      </div>
      <Honeypot />
      <Turnstile />
      <button type="submit" className="btn bp" disabled={pending}>
        {pending ? "Sending…" : "Send proof"}
      </button>
      <p className={s.hint} style={{ margin: 0 }}>
        We check it against our account, then email you. Sending proof doesn&apos;t mark the invoice paid.
      </p>
    </form>
  );
}

const IDLE: UnlockState = { status: "idle" };

/** Email check for invoices that ask for it. */
export function UnlockForm({ refCode }: { refCode: string }) {
  const [state, action, pending] = useActionState(unlockInvoice, IDLE);
  const id = useId();
  return (
    <form onSubmit={keepFieldsSubmit(action, pending)} className={s.form} aria-label="Confirm billing email">
      <input type="hidden" name="ref" value={refCode} />
      <div className="field">
        <label htmlFor={id}>Billing email</label>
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
        {pending ? "Checking…" : "Show invoice"}
      </button>
    </form>
  );
}

export function PrintButton() {
  return (
    <button type="button" className="btn bs" onClick={() => window.print()}>
      Print or save PDF
    </button>
  );
}
