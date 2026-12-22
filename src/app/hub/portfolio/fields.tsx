"use client";

import { useRef, useState } from "react";
import { CLOUD_BASE } from "@/lib/cloudinary-cloud";
import { verifyPortfolioImage } from "@/modules/portfolio/actions";
import type { PortfolioImage } from "@/modules/portfolio/data";
import s from "./editor.module.css";

const MAX = 5 * 1024 * 1024;

async function isImage(file: File) {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  const ascii = String.fromCharCode(...b);
  return hex.startsWith("ffd8ff") || hex.startsWith("89504e47") || (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP");
}

/** Signs, uploads to Cloudinary, then has the server verify the upload. */
async function upload(file: File): Promise<PortfolioImage> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !(await isImage(file))) throw new Error("Use a JPG, PNG or WebP image.");
  if (file.size > MAX) throw new Error("Images can be up to 5 MB.");
  const sig = await fetch("/api/hub/portfolio/sign", { method: "POST" });
  const signed = (await sig.json().catch(() => ({}))) as { uploadUrl?: string; fields?: Record<string, string>; error?: string };
  if (!sig.ok || !signed.uploadUrl || !signed.fields) throw new Error(signed.error ?? "Could not start the upload.");
  const body = new FormData();
  for (const [k, v] of Object.entries(signed.fields)) body.set(k, String(v));
  body.set("file", file);
  const res = await fetch(signed.uploadUrl, { method: "POST", body });
  if (!res.ok) throw new Error("The upload was refused. Try another image.");
  const r = (await res.json()) as { public_id: string; version: number; signature: string; secure_url: string; width: number; height: number };
  const v = await verifyPortfolioImage({ publicId: r.public_id, version: r.version, signature: r.signature, secureUrl: r.secure_url, width: r.width, height: r.height });
  if (!v.ok) throw new Error(v.message);
  return v.image;
}

export function ImageField({
  label,
  value,
  onChange,
  uploads,
  shape = "square",
  hint,
  withAlt = true,
}: {
  label: string;
  value: PortfolioImage | null;
  onChange: (v: PortfolioImage | null) => void;
  uploads: boolean;
  shape?: "square" | "wide" | "small";
  hint?: string;
  withAlt?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [local, setLocal] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const src = local ?? (value ? `${CLOUD_BASE}/c_fill,g_auto,w_240,h_${shape === "wide" ? 104 : 240},f_auto,q_auto/${value.path}` : null);

  async function onFile(file?: File) {
    if (!file) return;
    setMsg(null);
    setBusy(true);
    try {
      const img = await upload(file);
      setLocal(URL.createObjectURL(file));
      onChange({ ...img, alt: value?.alt ?? "" });
      setMsg("Uploaded.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className={s.image} data-shape={shape}>
      <div className={s.imageRow}>
        <span className={s.imageBox} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {src ? <img src={src} alt="" /> : null}
        </span>
        <div className={s.imageCtl}>
          <span className={s.imageLabel}>{label}</span>
          <div className={s.inline}>
            {uploads ? (
              <label className="btn bs" data-size="sm">
                {busy ? "Uploading…" : value ? "Replace" : "Upload"}
                <input ref={input} className={s.file} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} aria-label={`Upload ${label.toLowerCase()}`} onChange={(e) => onFile(e.target.files?.[0])} />
              </label>
            ) : null}
            {value ? (
              <button
                type="button"
                className="btn bs"
                data-size="sm"
                onClick={() => {
                  setLocal(null);
                  onChange(null);
                }}
              >
                Remove
              </button>
            ) : null}
          </div>
          <span className={s.hint} role="status">
            {msg ?? (uploads ? hint ?? "JPG, PNG or WebP, up to 5 MB." : "Image uploads aren’t available right now.")}
          </span>
        </div>
      </div>
      {withAlt && value ? (
        <label className={s.field}>
          <span>Image description</span>
          <input className="input" value={value.alt} maxLength={200} onChange={(e) => onChange({ ...value, alt: e.target.value })} placeholder="What the image shows" />
        </label>
      ) : null}
    </div>
  );
}

/**
 * A list members can reorder by dragging the handle (mouse or touch) or with the arrow keys on it.
 */
export function Sortable<T extends { id: string }>({
  items,
  onChange,
  label,
  render,
}: {
  items: T[];
  onChange: (next: T[]) => void;
  label: (item: T) => string;
  render: (item: T, index: number) => React.ReactNode;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [live, setLive] = useState("");

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    onChange(next);
    setLive(`${label(x)} moved to position ${to + 1} of ${items.length}.`);
  };

  function onPointerDown(e: React.PointerEvent<HTMLButtonElement>, id: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(id);
  }

  function onPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    if (!dragging || !list.current) return;
    const rows = [...list.current.children] as HTMLElement[];
    const from = items.findIndex((i) => i.id === dragging);
    let to = from;
    rows.forEach((row, i) => {
      const r = row.getBoundingClientRect();
      if (e.clientY > r.top && e.clientY < r.bottom) to = i;
    });
    if (to !== from) move(from, to);
  }

  return (
    <>
      <ol ref={list} className={s.sortable}>
        {items.map((item, i) => (
          <li key={item.id} className={s.sortRow} data-dragging={dragging === item.id ? "" : undefined}>
            <button
              type="button"
              className={s.handle}
              aria-label={`Move ${label(item)}. Use the arrow keys.`}
              onPointerDown={(e) => onPointerDown(e, item.id)}
              onPointerMove={onPointerMove}
              onPointerUp={() => setDragging(null)}
              onPointerCancel={() => setDragging(null)}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  move(i, i - 1);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  move(i, i + 1);
                }
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                <circle cx="9" cy="6" r="1.6" />
                <circle cx="15" cy="6" r="1.6" />
                <circle cx="9" cy="12" r="1.6" />
                <circle cx="15" cy="12" r="1.6" />
                <circle cx="9" cy="18" r="1.6" />
                <circle cx="15" cy="18" r="1.6" />
              </svg>
            </button>
            <div className={s.sortBody}>{render(item, i)}</div>
          </li>
        ))}
      </ol>
      <span className={s.sr} aria-live="polite">
        {live}
      </span>
    </>
  );
}

/** ISO time ↔ the value of a datetime-local input (the member's own time zone). */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
