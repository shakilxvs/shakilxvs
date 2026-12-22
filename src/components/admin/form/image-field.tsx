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
      <div className="a-img">
        <span className="a-img-thumb" style={{ backgroundImage: thumb ? `url("${thumb}")` : undefined }} role="img" aria-label={value ? `Selected: ${value.alt || value.path}` : "No image selected"} />
        <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setOpen(true)}>
              {value ? "Change image" : "Choose image"}
            </button>
            {value ? (
              <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setValue(null)}>
                Remove
              </button>
            ) : null}
          </div>
          {value ? (
            <label className="field" htmlFor={id} style={{ fontSize: 14 }}>
              Alt text
              <input id={id} className="input" value={value.alt} maxLength={300} onChange={(e) => setValue({ ...value, alt: e.target.value })} placeholder="Empty only if decorative" />
            </label>
          ) : null}
          {value ? (
            <span className="a-hint" style={{ overflowWrap: "anywhere" }}>
              {value.path} · {value.width}×{value.height}
            </span>
          ) : null}
        </div>
      </div>
      {error ? <p className="a-err">{error}</p> : null}
      <MediaPicker
        open={open}
        onClose={() => setOpen(false)}
        onPick={(it: MediaItem) => setValue({ path: it.path, alt: value?.alt || it.alt, width: it.width ?? 1600, height: it.height ?? 1000 })}
      />
    </fieldset>
  );
}
