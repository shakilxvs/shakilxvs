"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { keepFieldsSubmit } from "@/components/forms/keep-fields";
import { Turnstile } from "@/components/forms/turnstile";
import { INITIAL_FORM_STATE, type FormState } from "@/modules/forms";
import { FILE_KINDS, fieldName, fileKind, fileMaxMb, type FormFieldDef, type UploadRef } from "@/modules/recruitment/form-schema";
import { t } from "@/modules/site/strings";
import s from "@/app/(site)/careers/careers.module.css";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;
/** The page's Texts (`apply.*`); a missing key falls back to its built-in default. */
type Labels = Partial<Record<string, string>>;
type L = (key: string, vars?: Record<string, string | number>) => string;

const Optional = ({ l }: { l: L }) => <span style={{ color: "var(--ink3)", fontWeight: 500 }}> {l("apply.optional")}</span>;

/**
 * Role application form, rendered from the role's questions. Fixed name and email first,
 * the privacy consent last. Files go straight to Cloudinary as private uploads; only the
 * signed result is posted with the form. The server re-checks everything.
 */
export function ApplicationForm({
  action,
  fields,
  role,
  uploads,
  labels = {},
}: {
  action: Action;
  fields: FormFieldDef[];
  role: string;
  uploads: boolean;
  labels?: Labels;
}) {
  const l: L = (key, vars) => t(labels, key, vars);
  const [state, formAction, pending] = useActionState(action, INITIAL_FORM_STATE);
  const [busy, setBusy] = useState(0);
  const sentRef = useRef<HTMLHeadingElement>(null);
  const sent = state.status === "success";
  useEffect(() => {
    if (sent) sentRef.current?.focus();
  }, [sent]);

  const fe = state.fieldErrors ?? {};

  if (sent) {
    return (
      <div className={s.sent} role="status">
        <span className="pill p-ok">{l("apply.success.pill")}</span>
        <h2 ref={sentRef} tabIndex={-1} className="h2" style={{ fontSize: "clamp(32px, 3.4vw, 48px)" }}>
          {l("apply.success.title")}
        </h2>
        <p className="lead" style={{ margin: 0 }}>
          {l("apply.success.body", { role })}
        </p>
        {state.ref && state.ref !== "OK" ? <p style={{ margin: 0, color: "var(--ink2)" }}>{l("apply.success.reference", { ref: state.ref })}</p> : null}
      </div>
    );
  }

  return (
    <form className={s.fm} onSubmit={keepFieldsSubmit(formAction, pending)} aria-label={l("apply.form_aria", { role })} noValidate>
      <Honeypot />
      <Text name="name" label={l("apply.name")} autoComplete="name" required error={fe.name} l={l} />
      <Text name="email" label={l("apply.email")} type="email" autoComplete="email" required error={fe.email} l={l} />
      {fields.map((f) => (
        <Question key={f.key} f={f} error={fe[fieldName(f.key)]} uploads={uploads} onBusy={(d) => setBusy((n) => n + d)} l={l} />
      ))}
      <div className={s.full}>
        <label className={s.consent}>
          <input type="checkbox" name="consent" aria-invalid={fe.consent ? true : undefined} aria-describedby={fe.consent ? "ap-consent-err" : undefined} />
          <span>
            {l("apply.consent")} <Link href="/privacy">{l("apply.privacy_link")}</Link>.
          </span>
        </label>
        {fe.consent ? (
          <p id="ap-consent-err" className={s.err}>
            {fe.consent}
          </p>
        ) : null}
      </div>
      <div className={s.full}>
        <Turnstile />
      </div>
      <div className={`${s.full} ${s.actions}`}>
        <button type="submit" className="btn bp" aria-disabled={pending || busy > 0} disabled={pending || busy > 0}>
          {pending ? l("apply.sending") : busy > 0 ? l("apply.uploading") : l("apply.submit")}
        </button>
        <span aria-live="polite" style={{ color: state.status === "error" ? "var(--danger)" : "var(--ink2)" }}>
          {state.status === "error" && state.message ? state.message : ""}
        </span>
      </div>
    </form>
  );
}

function Text({
  name,
  label,
  type = "text",
  required,
  error,
  autoComplete,
  help,
  full,
  l,
}: {
  l: L;
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  error?: string;
  autoComplete?: string;
  help?: string;
  full?: boolean;
}) {
  const id = useId();
  return (
    <div className={`field ${full ? s.full : ""}`}>
      <label htmlFor={id}>
        {label}
        {required ? null : <Optional l={l} />}
      </label>
      {help ? (
        <span id={`${id}-h`} className={s.help}>
          {help}
        </span>
      ) : null}
      <input
        id={id}
        name={name}
        type={type}
        className={`input ${s.input}`}
        autoComplete={autoComplete}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={[help ? `${id}-h` : "", error ? `${id}-e` : ""].filter(Boolean).join(" ") || undefined}
        inputMode={type === "url" ? "url" : type === "tel" ? "tel" : undefined}
        placeholder={type === "url" ? "https://" : undefined}
      />
      {error ? (
        <p id={`${id}-e`} className={s.err}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Question({ f, error, uploads, onBusy, l }: { f: FormFieldDef; error?: string; uploads: boolean; onBusy: (d: number) => void; l: L }) {
  const optional = <Optional l={l} />;
  const id = useId();
  const name = fieldName(f.key);
  const describedBy = [f.help ? `${id}-h` : "", error ? `${id}-e` : ""].filter(Boolean).join(" ") || undefined;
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
  const common = { "aria-invalid": error ? true : undefined, "aria-describedby": describedBy, "aria-required": f.required || undefined };

  switch (f.type) {
    case "text":
    case "email":
    case "phone":
    case "url":
    case "number":
    case "date": {
      const type = { text: "text", email: "email", phone: "tel", url: "url", number: "number", date: "date" }[f.type];
      return (
        <div className="field">
          <label htmlFor={id}>
            {f.label}
            {f.required ? null : optional}
          </label>
          {help}
          <input
            id={id}
            name={name}
            type={type}
            className={`input ${s.input}`}
            maxLength={f.type === "text" ? (f.config.maxLength ?? 300) : undefined}
            min={f.type === "number" ? f.config.min : undefined}
            max={f.type === "number" ? f.config.max : undefined}
            placeholder={f.type === "url" ? "https://" : undefined}
            {...common}
          />
          {err}
        </div>
      );
    }
    case "textarea":
      return (
        <div className={`field ${s.full}`}>
          <label htmlFor={id}>
            {f.label}
            {f.required ? null : optional}
          </label>
          {help}
          <textarea id={id} name={name} className={`input ${s.input}`} maxLength={f.config.maxLength ?? 4000} {...common} />
          {err}
        </div>
      );
    case "select":
    case "multiselect":
      return (
        <fieldset className={`${s.fieldset} ${s.full}`} aria-describedby={describedBy} aria-invalid={error ? true : undefined}>
          <legend className={s.legend}>
            {f.label}
            {f.required ? null : optional}
            {f.type === "multiselect" && f.config.maxChoices ? (
              <span style={{ color: "var(--ink3)", fontWeight: 500 }}> {l("apply.max_choices", { n: f.config.maxChoices })}</span>
            ) : null}
          </legend>
          {help}
          <div className={s.chips}>
            {f.options.map((o) => (
              <label key={o} className={s.chip}>
                <input type={f.type === "select" ? "radio" : "checkbox"} name={name} value={o} />
                {o}
              </label>
            ))}
          </div>
          {err}
        </fieldset>
      );
    case "consent":
      return (
        <div className={s.full}>
          <label className={s.consent}>
            <input type="checkbox" name={name} {...common} />
            <span>
              {f.label}
              {f.required ? null : optional}
            </span>
          </label>
          {help}
          {err}
        </div>
      );
    case "file":
      return <FileQuestion f={f} id={id} name={name} help={help} err={err} describedBy={describedBy} uploads={uploads} onBusy={onBusy} l={l} />;
  }
}

/** Reads the first bytes to confirm the file is what its name says (PDF, Word, ZIP, images). */
async function sniff(file: File, ext: string): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  const ascii = String.fromCharCode(...b);
  if (ext === "pdf") return ascii.startsWith("%PDF");
  if (ext === "docx" || ext === "zip") return hex.startsWith("504b0304");
  if (ext === "doc") return hex.startsWith("d0cf11e0");
  if (ext === "jpg" || ext === "jpeg") return hex.startsWith("ffd8ff");
  if (ext === "png") return hex.startsWith("89504e47");
  if (ext === "webp") return ascii.startsWith("RIFF");
  return false;
}

function FileQuestion({
  f,
  id,
  name,
  help,
  err,
  describedBy,
  uploads,
  onBusy,
  l,
}: {
  l: L;
  f: FormFieldDef;
  id: string;
  name: string;
  help: React.ReactNode;
  err: React.ReactNode;
  describedBy?: string;
  uploads: boolean;
  onBusy: (d: number) => void;
}) {
  const kind = FILE_KINDS[fileKind(f.config)];
  const maxMb = fileMaxMb(f.config);
  const [done, setDone] = useState<UploadRef | null>(null);
  const [status, setStatus] = useState<{ tone: "ok" | "error" | "busy"; text: string } | null>(null);

  async function upload(file: File) {
    setDone(null);
    const ext = (file.name.split(".").pop() ?? "").toLowerCase();
    if (!(kind.formats as readonly string[]).includes(ext)) return setStatus({ tone: "error", text: l("apply.file.wrong_type", { kinds: kind.label }) });
    if (file.size > maxMb * 1024 * 1024) return setStatus({ tone: "error", text: l("apply.file.too_big", { mb: maxMb }) });
    if (!(await sniff(file, ext))) return setStatus({ tone: "error", text: l("apply.file.mismatch") });
    setStatus({ tone: "busy", text: l("apply.file.uploading", { name: file.name }) });
    onBusy(1);
    try {
      const sig = await fetch("/api/careers/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: fileKind(f.config) }),
      });
      const signed = (await sig.json().catch(() => ({}))) as { uploadUrl?: string; fields?: Record<string, string>; ticket?: string; error?: string };
      if (!sig.ok || !signed.uploadUrl || !signed.fields || !signed.ticket) throw new Error(signed.error ?? l("apply.file.start_failed"));
      const body = new FormData();
      for (const [k, v] of Object.entries(signed.fields)) body.set(k, v);
      body.set("file", file);
      const res = await fetch(signed.uploadUrl, { method: "POST", body });
      const r = (await res.json().catch(() => ({}))) as {
        public_id?: string;
        version?: number;
        signature?: string;
        resource_type?: string;
        format?: string;
        bytes?: number;
      };
      if (!res.ok || !r.public_id || !r.version || !r.signature) throw new Error(l("apply.file.failed"));
      setDone({
        ticket: signed.ticket,
        publicId: r.public_id,
        version: r.version,
        signature: r.signature,
        resourceType: r.resource_type === "image" ? "image" : "raw",
        format: (r.format ?? ext).toLowerCase(),
        bytes: r.bytes ?? file.size,
        name: file.name.slice(0, 200),
      });
      setStatus({ tone: "ok", text: l("apply.file.done", { name: file.name }) });
    } catch (e) {
      setStatus({ tone: "error", text: (e as Error).message });
    } finally {
      onBusy(-1);
    }
  }

  return (
    <div className={`field ${s.full}`}>
      <label htmlFor={id}>
        {f.label}
        {f.required && uploads ? null : <Optional l={l} />}
      </label>
      {help}
      {uploads ? (
        <>
          <input
            id={id}
            type="file"
            accept={kind.mime}
            className={`input ${s.input}`}
            aria-describedby={[describedBy, `${id}-st`].filter(Boolean).join(" ")}
            aria-required={f.required || undefined}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
            }}
          />
          <input type="hidden" name={name} value={done ? JSON.stringify([done]) : "[]"} />
          <span id={`${id}-st`} aria-live="polite" className={s.help} style={{ color: status?.tone === "error" ? "var(--danger)" : undefined }}>
            {status?.text ?? l("apply.file.hint", { kinds: kind.label, mb: maxMb })}
          </span>
        </>
      ) : (
        <span className={s.help}>{l("apply.file.unavailable")}</span>
      )}
      {err}
    </div>
  );
}
