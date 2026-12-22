"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { Turnstile } from "@/components/forms/turnstile";
import { INITIAL_FORM_STATE } from "@/modules/forms";
import { submitReviewByLink, submitReviewFromPortal } from "@/modules/reviews/public-actions";
import { fmt } from "@/modules/site/strings";
import type { ReviewLabels } from "./labels";
import s from "./review-form.module.css";

const MAX_PHOTO = 5 * 1024 * 1024;

type Source = { mode: "link"; token: string } | { mode: "portal"; clientId: string };

/**
 * One review form for the personal link (/review/<token>) and the client portal: a 1-5 rating,
 * their words, name, role and company (prefilled from the client record), an optional photo and
 * whether it may be shown publicly. What they send waits for the owner's approval.
 */
export function ReviewForm({
  source,
  defaults,
  uploads,
  labels: L,
  headingId,
}: {
  source: Source;
  defaults: { name: string; company: string };
  /** Photo uploads are set up (Cloudinary keys). */
  uploads: boolean;
  labels: ReviewLabels;
  /** The heading that names the form. */
  headingId: string;
}) {
  const [state, formAction, pending] = useActionState(source.mode === "link" ? submitReviewByLink : submitReviewFromPortal, INITIAL_FORM_STATE);
  const [rating, setRating] = useState(0);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const errRef = useRef<HTMLDivElement>(null);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};

  useEffect(() => {
    if (state.status === "success") doneRef.current?.focus();
    else if (state.status === "error") errRef.current?.focus();
  }, [state]);

  if (state.status === "success") {
    return (
      <div className={s.card} data-testid="review-thanks">
        <h2 ref={doneRef} tabIndex={-1} className="h3" style={{ margin: 0 }}>
          {L.thanksTitle}
        </h2>
        <p style={{ margin: "12px 0 0", color: "var(--ink2)" }}>{L.thanksText}</p>
      </div>
    );
  }

  const field = (name: string) => ({
    id: `rv-${name}`,
    name,
    "aria-invalid": errors[name] ? (true as const) : undefined,
    "aria-describedby": errors[name] ? `rv-${name}-err` : undefined,
  });
  const err = (name: string) =>
    errors[name] ? (
      <p id={`rv-${name}-err`} className={s.fieldErr}>
        {errors[name]}
      </p>
    ) : null;

  return (
    <form
      className={s.card}
      aria-labelledby={headingId}
      data-testid="review-form"
      noValidate
      // Submitted by hand, not through `action`: React resets a form after its action runs, which
      // would wipe what the client wrote whenever a field needs a fix.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      {source.mode === "link" ? <input type="hidden" name="token" value={source.token} /> : <input type="hidden" name="clientId" value={source.clientId} />}

      <fieldset className={s.stars} aria-describedby={errors.rating ? "rv-rating-err" : undefined}>
        <legend className={s.label}>{L.rating}</legend>
        <div className={s.starRow}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={s.star} data-on={n <= rating ? "true" : undefined}>
              <input type="radio" name="rating" value={String(n)} aria-label={fmt(L.ratingN, { n })} checked={rating === n} onChange={() => setRating(n)} required />
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M12 2.6l2.83 5.94 6.52.78-4.8 4.5 1.24 6.45L12 17.1l-5.79 3.17 1.24-6.45-4.8-4.5 6.52-.78L12 2.6z"
                />
              </svg>
            </label>
          ))}
        </div>
      </fieldset>
      {err("rating")}

      <div className={s.block}>
        <label className={s.label} htmlFor="rv-quote">
          {L.quote}
        </label>
        <p className={s.hint} id="rv-quote-hint">
          {L.quoteHint}
        </p>
        <textarea {...field("quote")} aria-describedby={errors.quote ? "rv-quote-err" : "rv-quote-hint"} className={s.input} rows={6} minLength={20} maxLength={1200} required />
        {err("quote")}
      </div>

      <div className={`${s.pair} ${s.block}`}>
        <div style={{ gridColumn: "1 / -1" }}>
          <label className={s.label} htmlFor="rv-name">
            {L.name}
          </label>
          <input {...field("name")} className={s.input} type="text" autoComplete="name" maxLength={80} defaultValue={defaults.name} required />
          {err("name")}
        </div>
        <div>
          <label className={s.label} htmlFor="rv-role">
            {L.role} <span className={s.opt}>{L.optional}</span>
          </label>
          <input {...field("role")} className={s.input} type="text" autoComplete="organization-title" maxLength={120} />
          {err("role")}
        </div>
        <div>
          <label className={s.label} htmlFor="rv-company">
            {L.company} <span className={s.opt}>{L.optional}</span>
          </label>
          <input {...field("company")} className={s.input} type="text" autoComplete="organization" maxLength={120} defaultValue={defaults.company} />
          {err("company")}
        </div>
      </div>

      <PhotoField source={source} uploads={uploads} L={L} error={errors.photo} />

      <div className={s.consent}>
        <input {...field("consent")} type="checkbox" value="on" />
        <label htmlFor="rv-consent">
          {L.consent}
          <span className={s.consentHint}>{L.consentHint}</span>
        </label>
      </div>
      {source.mode === "link" ? <Honeypot /> : null}

      {state.status === "error" && state.message ? (
        <div ref={errRef} tabIndex={-1} className={s.error} role="alert">
          {state.message}
        </div>
      ) : null}

      {source.mode === "link" ? (
        <div style={{ marginTop: 24 }}>
          <Turnstile />
        </div>
      ) : null}
      <div className={s.foot}>
        <button type="submit" className="btn bp" disabled={pending}>
          {pending ? L.sending : L.send}
        </button>
      </div>
    </form>
  );
}

/** Checks the first bytes, so a renamed file is caught before the upload. */
async function looksLikeImage(file: File) {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  const jpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const webp = b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  return png || jpg || webp;
}

function PhotoField({ source, uploads, L, error }: { source: Source; uploads: boolean; L: ReviewLabels; error?: string }) {
  const [value, setValue] = useState("");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setMsg(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !(await looksLikeImage(file))) return setMsg(L.photoErrType);
    if (file.size > MAX_PHOTO) return setMsg(L.photoErrSize);
    setBusy(true);
    try {
      const sig = await fetch("/api/review/photo/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(source.mode === "link" ? { token: source.token } : { clientId: source.clientId }),
      });
      const signed = (await sig.json()) as { uploadUrl?: string; fields?: Record<string, string> };
      if (!sig.ok || !signed.uploadUrl || !signed.fields) throw new Error();
      const body = new FormData();
      for (const [k, v] of Object.entries(signed.fields)) body.set(k, String(v));
      body.set("file", file);
      const res = await fetch(signed.uploadUrl, { method: "POST", body });
      if (!res.ok) throw new Error();
      const r = (await res.json()) as { public_id: string; version: number; signature: string; secure_url: string; width: number; height: number };
      setValue(JSON.stringify({ publicId: r.public_id, version: r.version, signature: r.signature, secureUrl: r.secure_url, width: r.width, height: r.height }));
      setPreview(URL.createObjectURL(file));
      setMsg(L.photoDone);
    } catch {
      setMsg(L.photoErrUpload);
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className={`${s.stars} ${s.block}`} aria-describedby={error ? "rv-photo-err" : "rv-photo-msg"}>
      <legend className={s.label}>
        {L.photo} <span className={s.opt}>{L.optional}</span>
      </legend>
      <input type="hidden" name="photo" value={value} />
      <div className={s.photo}>
        {/* A local preview (blob: URL) of the photo just uploaded. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview ? <img src={preview} alt="" /> : <span className={s.photoPh} aria-hidden="true" />}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0, flex: "1 1 200px" }}>
          {uploads ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <label className={`btn bs ${s.fileBtn}`}>
                {busy ? L.photoUploading : L.photoUpload}
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
              </label>
              {preview ? (
                <button
                  type="button"
                  className="btn bs"
                  onClick={() => {
                    setValue("");
                    setPreview("");
                    setMsg(null);
                  }}
                >
                  {L.photoRemove}
                </button>
              ) : null}
            </div>
          ) : null}
          <span id="rv-photo-msg" className={s.opt} role="status" style={{ fontSize: 14.5 }}>
            {uploads ? (msg ?? L.photoHint) : L.photoOff}
          </span>
        </div>
      </div>
      {error ? (
        <p id="rv-photo-err" className={s.fieldErr}>
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
