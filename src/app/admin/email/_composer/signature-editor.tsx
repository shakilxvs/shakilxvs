"use client";

import { useCallback, useMemo, useState } from "react";
import { EditorForm, useFieldError, useFormPending } from "@/components/admin/form/editor-form";
import { MediaPicker } from "@/components/admin/media-picker";
import { previewSignature, saveSignatureAction } from "@/modules/email/composer-actions";
import { isLibraryImage } from "@/modules/email/rich";
import { PreviewPane } from "./preview";

type LinkRow = { label: string; href: string };
export type SignatureValues = {
  id: string;
  label: string;
  fullName: string;
  title: string;
  company: string;
  imageUrl: string;
  imageShape: "round" | "square";
  phone: string;
  email: string;
  website: string;
  links: LinkRow[];
  socials: LinkRow[];
  isDefault: boolean;
};

export const EMPTY_SIGNATURE: SignatureValues = {
  id: "",
  label: "",
  fullName: "",
  title: "",
  company: "shakilxvs",
  imageUrl: "",
  imageShape: "round",
  phone: "",
  email: "",
  website: "",
  links: [],
  socials: [],
  isDefault: false,
};

/** Signature form with a live preview of a short letter signed with it. */
export function SignatureEditor({ initial }: { initial: SignatureValues }) {
  const [v, setV] = useState(initial);
  const [picker, setPicker] = useState(false);
  const [pickNote, setPickNote] = useState("");
  const set = <K extends keyof SignatureValues>(k: K, val: SignatureValues[K]) => setV((s) => ({ ...s, [k]: val }));

  const fields = useMemo(
    () => ({
      label: v.label,
      fullName: v.fullName,
      title: v.title,
      company: v.company,
      imageUrl: v.imageUrl,
      imageShape: v.imageShape,
      phone: v.phone,
      email: v.email,
      website: v.website,
      links: JSON.stringify(v.links),
      socials: JSON.stringify(v.socials),
    }),
    [v],
  );
  const render = useCallback((scheme: "light" | "dark") => previewSignature({ ...fields, scheme }), [fields]);

  return (
    <div className="ec-wrap">
      <EditorForm action={saveSignatureAction} className="a-card ec-sigform" aria-label="Signature">
        <input type="hidden" name="id" value={v.id} />
        <div className="a-card-h">
          <h2>{v.id ? `Edit “${initial.label}”` : "New signature"}</h2>
        </div>
        <div className="a-card-b ec-sig-grid">
          <Field name="label" label="Name of this signature" hint="Only you see it, e.g. Founder or Billing." value={v.label} onChange={(x) => set("label", x)} max={60} wide />
          <Field name="fullName" label="Sign with" value={v.fullName} onChange={(x) => set("fullName", x)} max={80} />
          <Field name="title" label="Title" value={v.title} onChange={(x) => set("title", x)} max={80} placeholder="Founder & designer" />
          <Field name="company" label="Company" value={v.company} onChange={(x) => set("company", x)} max={80} />
          <Field name="phone" label="Phone" value={v.phone} onChange={(x) => set("phone", x)} max={40} type="tel" />
          <Field name="email" label="Email" value={v.email} onChange={(x) => set("email", x)} max={200} type="email" />
          <Field name="website" label="Website" value={v.website} onChange={(x) => set("website", x)} max={300} placeholder="https://" />

          <div className="field ec-wide">
            <span>Photo or logo</span>
            <div className="ec-sig-img">
              {v.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- Cloudinary URL from the library
                <img src={v.imageUrl} alt="" data-shape={v.imageShape} />
              ) : (
                <span className="ec-sig-ph" data-shape={v.imageShape} aria-hidden="true">
                  {(v.fullName || "?").slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="ec-sig-img-act">
                <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setPicker(true)}>
                  {v.imageUrl ? "Change" : "Choose from media library"}
                </button>
                {v.imageUrl ? (
                  <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => set("imageUrl", "")}>
                    Remove
                  </button>
                ) : null}
                <span className="seg ec-seg" role="group" aria-label="Shape">
                  {(["round", "square"] as const).map((s) => (
                    <button key={s} type="button" className="sg" aria-pressed={v.imageShape === s} onClick={() => set("imageShape", s)}>
                      {s === "round" ? "Round (photo)" : "Square (logo)"}
                    </button>
                  ))}
                </span>
              </div>
            </div>
            <input type="hidden" name="imageUrl" value={v.imageUrl} />
            <input type="hidden" name="imageShape" value={v.imageShape} />
            {pickNote ? <p className="a-err">{pickNote}</p> : null}
            <FieldErr name="imageUrl" />
          </div>

          <Rows name="links" label="Links" hint="Up to 4, e.g. Book a call or Portfolio." max={4} rows={v.links} onChange={(r) => set("links", r)} />
          <Rows name="socials" label="Social profiles" hint="Up to 8. Shown as a row of names under the signature." max={8} rows={v.socials} onChange={(r) => set("socials", r)} />

          <label className="ec-check ec-wide">
            <input type="checkbox" name="isDefault" checked={v.isDefault} onChange={(e) => set("isDefault", e.target.checked)} />
            <span>Use as the default for new emails</span>
          </label>
        </div>
        <div className="ec-actions">
          <Save />
        </div>
      </EditorForm>

      <PreviewPane render={render} watch={JSON.stringify(fields)} devices={false} />

      <MediaPicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(item) => {
          if (!isLibraryImage(item.url)) return setPickNote("Choose a picture uploaded to the Cloudinary library.");
          setPickNote("");
          set("imageUrl", item.url);
        }}
      />
    </div>
  );
}

function Save() {
  const pending = useFormPending();
  return (
    <button type="submit" className="btn bp a-btn" disabled={pending}>
      {pending ? "Saving…" : "Save signature"}
    </button>
  );
}

function FieldErr({ name }: { name: string }) {
  const e = useFieldError(name);
  return e ? <p className="a-err">{e}</p> : null;
}

function Field({
  name,
  label,
  hint,
  value,
  onChange,
  max,
  type = "text",
  placeholder,
  wide,
}: {
  name: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  type?: string;
  placeholder?: string;
  wide?: boolean;
}) {
  const error = useFieldError(name);
  const id = `sig-${name}`;
  return (
    <div className={`field${wide ? " ec-wide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {hint ? (
        <span id={`${id}-hint`} className="a-hint">
          {hint}
        </span>
      ) : null}
      <input
        id={id}
        className="input"
        name={name}
        type={type}
        value={value}
        maxLength={max}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined}
      />
      {error ? (
        <p id={`${id}-err`} className="a-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Rows({ name, label, hint, max, rows, onChange }: { name: string; label: string; hint: string; max: number; rows: LinkRow[]; onChange: (r: LinkRow[]) => void }) {
  const error = useFieldError(name);
  const edit = (i: number, k: keyof LinkRow, val: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  return (
    <fieldset className="ec-rows ec-wide">
      <legend>{label}</legend>
      <span className="a-hint">{hint}</span>
      {rows.map((r, i) => (
        <div key={i} className="ec-rows-r">
          <input className="input" aria-label={`${label} ${i + 1} label`} placeholder="Label" maxLength={40} value={r.label} onChange={(e) => edit(i, "label", e.target.value)} />
          <input className="input" aria-label={`${label} ${i + 1} link`} placeholder="https://" maxLength={500} value={r.href} onChange={(e) => edit(i, "href", e.target.value)} />
          <button type="button" className="ec-x" aria-label={`Remove ${r.label || `row ${i + 1}`}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            ×
          </button>
        </div>
      ))}
      {rows.length < max ? (
        <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => onChange([...rows, { label: "", href: "" }])}>
          Add {name === "socials" ? "a profile" : "a link"}
        </button>
      ) : null}
      <input type="hidden" name={name} value={JSON.stringify(rows)} />
      {error ? <p className="a-err">{error}</p> : null}
    </fieldset>
  );
}
