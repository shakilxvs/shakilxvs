"use client";

import { useEffect, useRef } from "react";
import { CLOUD_BASE } from "@/lib/cloudinary-cloud";
import { cropStep } from "@/lib/image-frame";
import type { CropRect, FocusPoint, ImageValue } from "@/modules/site/fields";
import x from "./image-adjust.module.css";

type Img = NonNullable<ImageValue>;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v * 1000) / 1000;

/** The kept part for a zoom level, centred on the focus point and kept inside the picture. */
function cropFor(zoom: number, f: FocusPoint): CropRect | undefined {
  if (zoom <= 1.001) return undefined;
  const w = round(1 / zoom);
  return { x: round(clamp(f.x - w / 2, 0, 1 - w)), y: round(clamp(f.y - w / 2, 0, 1 - w)), w, h: w };
}

const PREVIEWS = [
  { label: "Square", aspect: 1 },
  { label: "Portrait", aspect: 4 / 5 },
  { label: "Wide", aspect: 16 / 9 },
];

/**
 * Crop and focus point for one picked image. Click (or use the arrow keys on) the picture to set
 * the point that must stay in frame; the zoom keeps only part of the picture. Every change is
 * applied at once (undo takes it back), and the small frames show how layouts will cut it.
 */
export function ImageAdjust({ image, onChange, onClose }: { image: Img; onChange: (v: Img) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const focus = image.focus ?? { x: 0.5, y: 0.5 };
  const zoom = image.crop ? round(1 / image.crop.w) : 1;
  const crop = image.crop ?? { x: 0, y: 0, w: 1, h: 1 };

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const set = (next: { focus?: FocusPoint; zoom?: number }) => {
    const f = next.focus ?? focus;
    const z = next.zoom ?? zoom;
    const { crop: _c, focus: _f, ...rest } = image;
    void _c;
    void _f;
    const c = cropFor(z, f);
    onChange({ ...rest, focus: { x: round(f.x), y: round(f.y) }, ...(c ? { crop: c } : {}) });
  };

  const src = `${CLOUD_BASE}/c_limit,w_900,f_auto,q_auto/${image.path}`;
  const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

  return (
    <dialog ref={ref} className="a-dialog a-wide" aria-label="Crop and focus" onClose={onClose}>
      <div className="a-card-h">
        <h2>Crop and focus</h2>
        <button type="button" className="a-icon-btn" aria-label="Close" onClick={() => ref.current?.close()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="a-fields" style={{ gap: 14 }}>
        <p className="a-hint" style={{ margin: 0 }}>
          Click the part of the picture that must always show (a face, a product). Zoom in to keep only part of it. Layouts that cut the picture to a shape keep that point in frame.
        </p>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Focus point"
          aria-valuetext={`${Math.round(focus.x * 100)}% across, ${Math.round(focus.y * 100)}% down. Arrow keys move it.`}
          aria-valuenow={Math.round(focus.x * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className={x.stage}
          style={{ aspectRatio: `${image.width} / ${image.height}` }}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            set({ focus: { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) } });
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 0.1 : 0.02;
            const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
            if (!d) return;
            e.preventDefault();
            set({ focus: { x: clamp(focus.x + d[0], 0, 1), y: clamp(focus.y + d[1], 0, 1) } });
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- an admin-only preview at the picture's own size */}
          <img src={src} alt="" draggable={false} className={x.img} />
          <span className={x.keep} style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }} aria-hidden="true" />
          <span className={x.dot} style={{ left: pct(focus.x), top: pct(focus.y) }} aria-hidden="true" />
        </div>
        <label className="field">
          Zoom: {zoom.toFixed(1)}×
          <input type="range" min={1} max={4} step={0.1} value={zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} />
        </label>
        <div className={x.previews} aria-label="How layouts will cut it">
          {PREVIEWS.map((p) => {
            const step = cropStep({ ...image, focus }, p.aspect) ?? "";
            return (
              <figure key={p.label} style={{ margin: 0 }}>
                <span
                  className="a-img-thumb"
                  style={{
                    aspectRatio: `${p.aspect}`,
                    width: 120,
                    height: "auto",
                    backgroundImage: `url("${CLOUD_BASE}/${step ? `${step}/` : ""}c_limit,w_240,f_auto,q_auto/${image.path}")`,
                  }}
                  aria-hidden="true"
                />
                <figcaption className="a-hint">{p.label}</figcaption>
              </figure>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button
            type="button"
            className="btn bs a-btn"
            onClick={() => {
              const { crop: _c, focus: _f, ...rest } = image;
              void _c;
              void _f;
              onChange(rest);
            }}
          >
            Reset
          </button>
          <button type="button" className="btn bp a-btn" onClick={() => ref.current?.close()}>
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}
