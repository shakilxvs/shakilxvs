"use client";

import { useId, useState } from "react";
import type { MediaItem } from "@/modules/media/actions";
import { MediaPicker } from "../media-picker";
import { useFieldError } from "./editor-form";
import { CLOUD_BASE } from "@/lib/cloudinary-cloud";

type ImageValue = { path: string; alt: string; width: number; height: number } | null;

const CLOUD = CLOUD_BASE;

/** Cloudinary image reference (path, alt, size), chosen from the media library. Sent as JSON. */
export function ImageField({ name, label, hint, defaultValue }: { name: string; label: string; hint?: string; defaultValue?: ImageValue }) {
  const id = useId();
  const error = useFieldError(name);
  const [value, setValue] = useState<ImageValue>(defaultValue ?? null);
  const [open, setOpen] = useState(false);
  const thumb = value?.path ? `${CLOUD}/c_fill,w_240,h_168,f_auto,q_auto/${value.path}` : "";
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ padding: 0, marginBottom: 8 }}>{label}</legend>
      {hint ? <span className="a-hint">{hint}</span> : null}
      <input type="hidden" name={name} value={value ? JSON.stringify(value) : ""} />
      {value ? (
        <div className="a-img">
          <span className="a-img-thumb" style={{ backgroundImage: thumb ? `url("${thumb}")` : undefined }} role="img" aria-label={`Selected: ${value.alt || value.path}`} />
          <div className="a-img-side">
            <div className="a-img-btns">
              <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setOpen(true)}>
                Change image
              </button>
              <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setValue(null)}>
                Remove
              </button>
            </div>
            <label className="field" htmlFor={id} style={{ fontSize: 14 }}>
              Alt text
              <input id={id} className="input" value={value.alt} maxLength={300} onChange={(e) => setValue({ ...value, alt: e.target.value })} placeholder="Empty only if decorative" />
            </label>
            {/* The file's name and size; the full library path is in the tooltip. */}
            <span className="a-hint a-img-meta" title={value.path}>
              {value.path.split("/").pop()} · {value.width}×{value.height}
            </span>
          </div>
        </div>
      ) : (
        <button type="button" className="a-img-empty" onClick={() => setOpen(true)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2.5" />
            <circle cx="9" cy="10" r="1.8" />
            <path d="m4 18 5-5 4 4 2.5-2.5L20 18" />
          </svg>
          Choose image
        </button>
      )}
      {error ? <p className="a-err">{error}</p> : null}
      <MediaPicker
        open={open}
        onClose={() => setOpen(false)}
        onPick={(it: MediaItem) => setValue({ path: it.path, alt: value?.alt || it.alt, width: it.width ?? 1600, height: it.height ?? 1000 })}
      />
    </fieldset>
  );
}
