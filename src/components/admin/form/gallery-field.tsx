"use client";

import { useId, useState } from "react";
import type { MediaItem } from "@/modules/media/actions";
import { CLOUD_BASE } from "@/lib/cloudinary-cloud";
import { MediaPicker } from "../media-picker";
import { useFieldError } from "./editor-form";

type Img = { path: string; alt: string; width: number; height: number };

/** Ordered list of Cloudinary image references (a gallery), each with its own alt text. Sent as JSON. */
export function GalleryField({ name, label, hint, defaultValue, max = 24 }: { name: string; label: string; hint?: string; defaultValue?: readonly Img[] | null; max?: number }) {
  const id = useId();
  const error = useFieldError(name);
  const [items, setItems] = useState<Img[]>(defaultValue ? [...defaultValue] : []);
  const [open, setOpen] = useState(false);
  const move = (i: number, d: -1 | 1) =>
    setItems((list) => {
      const j = i + d;
      if (j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }} aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend style={{ padding: 0, marginBottom: 8 }}>{label}</legend>
      {hint ? (
        <span id={`${id}-hint`} className="a-hint">
          {hint}
        </span>
      ) : null}
      <input type="hidden" name={name} value={JSON.stringify(items)} />
      <div className="a-pairs">
        {items.map((img, i) => (
          <div className="a-img" key={`${img.path}-${i}`}>
            <span className="a-img-thumb" style={{ backgroundImage: `url("${CLOUD_BASE}/c_fill,w_240,h_168,f_auto,q_auto/${img.path}")` }} role="img" aria-label={img.alt || img.path} />
            <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minWidth: 0 }}>
              <label className="field" style={{ fontSize: 14 }}>
                Alt text {i + 1}
                <input className="input" value={img.alt} maxLength={300} placeholder="Empty only if decorative" onChange={(e) => setItems((list) => list.map((it, j) => (j === i ? { ...it, alt: e.target.value } : it)))} />
              </label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn bs a-btn a-btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move image ${i + 1} up`}>
                  Up
                </button>
                <button type="button" className="btn bs a-btn a-btn-sm" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label={`Move image ${i + 1} down`}>
                  Down
                </button>
                <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setItems((list) => list.filter((_, j) => j !== i))} aria-label={`Remove image ${i + 1}`}>
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {items.length < max ? (
        <button type="button" className="btn bs a-btn a-btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(true)}>
          Add images
        </button>
      ) : null}
      {error ? <p className="a-err">{error}</p> : null}
      <MediaPicker
        open={open}
        multiple
        max={Math.max(1, max - items.length)}
        onClose={() => setOpen(false)}
        // Several at once, in the order they were chosen; a picture already in the gallery isn't added twice.
        onPickMany={(picked: MediaItem[]) =>
          setItems((list) => [
            ...list,
            ...picked
              .filter((it, i) => !list.some((x) => x.path === it.path) && picked.findIndex((p) => p.path === it.path) === i)
              .map((it) => ({ path: it.path, alt: it.alt, width: it.width ?? 1600, height: it.height ?? 1000 })),
          ].slice(0, max))
        }
      />
    </fieldset>
  );
}
