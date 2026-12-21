"use client";

import { useEffect, useRef, useState } from "react";
import { listMedia, type MediaItem } from "@/modules/media/actions";
import { addPasted, thumbUrl, uploadFile } from "./media-client";

/**
 * Media library dialog: pick an existing file, upload a new one (signed, when Cloudinary is
 * configured), or paste a Cloudinary link. Calls `onPick` with the chosen item.
 */
export function MediaPicker({
  open,
  onClose,
  onPick,
  kind = "image",
}: {
  open: boolean;
  onClose: () => void;
  onPick: (item: MediaItem) => void;
  kind?: MediaItem["kind"] | "any";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [uploads, setUploads] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = setTimeout(() => {
      listMedia(q)
        .then((r) => {
          if (!live) return;
          setItems(kind === "any" ? r.items : r.items.filter((i) => i.kind === kind));
          setUploads(r.uploads);
        })
        .catch(() => live && setMsg("Could not load the library."));
    }, 150);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [open, q, kind]);

  const pick = (item: MediaItem) => {
    onPick(item);
    onClose();
  };

  const run = async (fn: () => Promise<MediaItem>) => {
    setBusy(true);
    setMsg("");
    try {
      pick(await fn());
      setUrl("");
      setAlt("");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} className="a-dialog a-wide" aria-label="Media library" onClose={onClose}>
      <div className="a-card-h">
        <h2>Media library</h2>
        <button type="button" className="a-icon-btn" aria-label="Close" onClick={onClose}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="a-fields" style={{ gap: 14 }}>
        <div className="a-row2">
          <label className="field">
            Alt text for a new file
            <input className="input" value={alt} maxLength={300} onChange={(e) => setAlt(e.target.value)} placeholder="Describe what the image shows" />
          </label>
          {uploads ? (
            <label className="field">
              Upload a file
              <input
                className="input"
                type="file"
                accept="image/*,video/mp4,video/webm,audio/mpeg,audio/wav"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void run(() => uploadFile(f, alt));
                  e.target.value = "";
                }}
                style={{ paddingTop: 10 }}
              />
            </label>
          ) : (
            <p className="a-hint" style={{ alignSelf: "end" }}>
              Uploads are off until the Cloudinary key and secret are set. Paste a Cloudinary link below.
            </p>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <label className="field" style={{ flex: 1 }}>
            Or paste a Cloudinary link
            <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://res.cloudinary.com/…/image/upload/v123/folder/file.jpg" />
          </label>
          <button type="button" className="btn bs a-btn" disabled={busy || !url.trim()} onClick={() => void run(() => addPasted(url, alt))}>
            Add link
          </button>
        </div>
        <p role="status" className={msg ? "a-err" : "a-hint"} style={{ margin: 0 }}>
          {busy ? "Working…" : msg}
        </p>
        <label className="field">
          Search the library
          <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Alt text or file name" />
        </label>
        {items.length ? (
          <div className="a-media-grid">
            {items.map((it) => (
              <button key={it.id} type="button" className="a-media-item" onClick={() => pick(it)} title={it.alt || it.path}>
                <span className="a-img-thumb" style={{ backgroundImage: thumbUrl(it) ? `url("${thumbUrl(it)}")` : undefined }} aria-hidden="true" />
                <span>{it.alt || it.path.split("/").pop()}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="a-empty">No files yet. Upload one or paste a link.</p>
        )}
      </div>
    </dialog>
  );
}
