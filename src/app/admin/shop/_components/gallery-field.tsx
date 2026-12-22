"use client";

import { useState } from "react";
import { useFieldError } from "@/components/admin/form/editor-form";
import { MediaPicker } from "@/components/admin/media-picker";
import { cld } from "@/lib/cloudinary-loader";

type Img = { path: string; alt: string; width: number; height: number };

/** Most photos a product takes. */
const MAX = 12;

/** Product photos in order (the first is the grid photo). Picked from the media library. Sent as JSON. */
export function GalleryField({ defaultValue }: { defaultValue: Img[] }) {
  const error = useFieldError("media");
  const [items, setItems] = useState<Img[]>(defaultValue);
  const [open, setOpen] = useState(false);
  const move = (i: number, d: -1 | 1) =>
    setItems((xs) => {
      const j = i + d;
      if (j < 0 || j >= xs.length) return xs;
      const next = [...xs];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ padding: 0, marginBottom: 8 }}>Photos</legend>
      <span className="a-hint">The first photo leads the grid. Portrait (4:5) works best. Up to 12.</span>
      <input type="hidden" name="media" value={JSON.stringify(items)} />
      {items.length ? (
        <ul style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12, margin: 0, padding: 0, listStyle: "none" }}>
          {items.map((it, i) => (
            <li key={`${it.path}-${i}`} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span
                className="a-img-thumb"
                role="img"
                aria-label={it.alt || it.path}
                style={{ width: "100%", height: 180, backgroundImage: `url("${cld(it.path, "c_fill,w_300,h_360,f_auto,q_auto")}")` }}
              />
              <input
                className="input"
                aria-label={`Photo ${i + 1} alt text`}
                placeholder="Alt text"
                value={it.alt}
                maxLength={300}
                onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
              />
              <div style={{ display: "flex", gap: 4 }}>
                <button type="button" className="a-icon-btn" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, -1)}>
                  ←
                </button>
                <button type="button" className="a-icon-btn" aria-label={`Move photo ${i + 1} later`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                  →
                </button>
                <button type="button" className="a-icon-btn" aria-label={`Remove photo ${i + 1}`} onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}>
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="a-empty" style={{ margin: 0 }}>
          No photos yet. The shop shows a coloured tile with the name until you add one.
        </p>
      )}
      {items.length < MAX ? (
        <button type="button" className="btn bs a-btn a-btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(true)}>
          Add photos
        </button>
      ) : null}
      {error ? <p className="a-err">{error}</p> : null}
      <MediaPicker
        open={open}
        multiple
        max={Math.max(1, MAX - items.length)}
        onClose={() => setOpen(false)}
        // Several at once, in the order they were chosen; a photo already here isn't added twice.
        onPickMany={(picked) =>
          setItems((xs) =>
            [
              ...xs,
              ...picked
                .filter((it, i) => !xs.some((x) => x.path === it.path) && picked.findIndex((p) => p.path === it.path) === i)
                .map((it) => ({ path: it.path, alt: it.alt, width: it.width ?? 1600, height: it.height ?? 2000 })),
            ].slice(0, MAX),
          )
        }
      />
    </fieldset>
  );
}
