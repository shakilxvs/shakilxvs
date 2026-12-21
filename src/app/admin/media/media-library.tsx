"use client";

import { useEffect, useRef, useState } from "react";
import { addPasted, thumbUrl, uploadFile } from "@/components/admin/media-client";
import { listMedia, removeMedia, updateMediaAlt, type MediaItem } from "@/modules/media/actions";

const fileName = (it: MediaItem) => it.path.split("/").pop() ?? it.path;

function MediaCard({ item, onSaved, onRemoved }: { item: MediaItem; onSaved: (alt: string) => void; onRemoved: () => void }) {
  const [alt, setAlt] = useState(item.alt);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const dirty = alt.trim() !== item.alt;
  const thumb = thumbUrl(item);
  const altId = `alt-${item.id}`;

  const save = async () => {
    setBusy(true);
    setMsg("");
    const r = await updateMediaAlt(item.id, alt).catch(() => ({ ok: false }));
    setBusy(false);
    if (r.ok) {
      onSaved(alt.trim());
      setMsg("Saved.");
    } else setMsg("Could not save.");
  };

  const remove = async () => {
    if (
      !window.confirm(`Remove “${fileName(item)}” from the library? Pages that already use it keep working; the file stays in Cloudinary.`)
    )
      return;
    setBusy(true);
    const r = await removeMedia(item.id).catch(() => ({ ok: false }));
    setBusy(false);
    if (r.ok) onRemoved();
    else setMsg("Could not remove.");
  };

  return (
    <li className="a-lib-item">
      <a href={item.url} target="_blank" rel="noreferrer" aria-label={`Open ${fileName(item)} in a new tab`}>
        <span className="a-img-thumb" style={{ backgroundImage: thumb ? `url("${thumb}")` : undefined }}>
          {thumb ? null : item.kind}
        </span>
      </a>
      <p className="a-lib-name" title={item.path}>
        {fileName(item)}
        {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
      </p>
      <form
        className="a-stack"
        style={{ gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label htmlFor={altId} className="a-hint">
          Alt text
        </label>
        <input
          id={altId}
          className="input"
          value={alt}
          maxLength={300}
          onChange={(e) => setAlt(e.target.value)}
          placeholder="Describe what it shows"
        />
        <div className="a-lib-actions">
          <button type="submit" className="btn bs a-btn a-btn-sm" disabled={busy || !dirty}>
            Save
          </button>
          <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy} onClick={() => void remove()}>
            Remove
          </button>
          <span role="status" className="a-hint">
            {msg}
          </span>
        </div>
      </form>
    </li>
  );
}

/** The media page: add (upload or paste), search, edit alt text, remove. */
export function MediaLibrary({ initial, uploads, cloud }: { initial: MediaItem[]; uploads: boolean; cloud: string }) {
  const [items, setItems] = useState(initial);
  const [q, setQ] = useState("");
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      listMedia(q, 120)
        .then((r) => live && setItems(r.items))
        .catch(() => live && setMsg({ tone: "error", text: "Could not load the library." }));
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  const add = async (fn: () => Promise<MediaItem>) => {
    setBusy(true);
    setMsg(null);
    try {
      const item = await fn();
      setItems((list) => [item, ...list.filter((i) => i.id !== item.id)]);
      setUrl("");
      setAlt("");
      setMsg({ tone: "ok", text: "Added to the library." });
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="a-stack">
      <section className="a-card" aria-labelledby="media-add">
        <div className="a-card-h">
          <h2 id="media-add">Add a file</h2>
        </div>
        <div className="a-fields" style={{ gap: 14 }}>
          {uploads ? null : (
            <p className="a-banner" data-tone="error" style={{ margin: 0 }}>
              Uploads are off until the Cloudinary API key and secret are set. You can still paste a link to a file in the {cloud}{" "}
              Cloudinary account.
            </p>
          )}
          <div className="a-row2">
            <label className="field">
              Alt text for the new file
              <input
                className="input"
                value={alt}
                maxLength={300}
                onChange={(e) => setAlt(e.target.value)}
                placeholder="Describe what the image shows"
              />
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
                    if (f) void add(() => uploadFile(f, alt));
                    e.target.value = "";
                  }}
                  style={{ paddingTop: 10 }}
                />
              </label>
            ) : null}
          </div>
          <form
            style={{ display: "flex", gap: 8, alignItems: "flex-end" }}
            onSubmit={(e) => {
              e.preventDefault();
              if (url.trim()) void add(() => addPasted(url, alt));
            }}
          >
            <label className="field" style={{ flex: 1 }}>
              {uploads ? "Or paste a Cloudinary link" : "Paste a Cloudinary link"}
              <input
                className="input"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={`https://res.cloudinary.com/${cloud}/image/upload/v123/folder/file.jpg`}
              />
            </label>
            <button type="submit" className="btn bs a-btn" disabled={busy || !url.trim()}>
              Add link
            </button>
          </form>
          <p role="status" className={msg?.tone === "error" ? "a-err" : "a-hint"} style={{ margin: 0 }}>
            {busy ? "Working…" : (msg?.text ?? "")}
          </p>
        </div>
      </section>

      <section className="a-card" aria-labelledby="media-lib">
        <div className="a-card-h">
          <h2 id="media-lib">Library</h2>
          <input
            className="input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search the library"
            placeholder="Alt text or file name"
            style={{ maxWidth: 320, minHeight: 44 }}
          />
        </div>
        {items.length ? (
          <ul className="a-lib-grid">
            {items.map((it) => (
              <MediaCard
                key={it.id}
                item={it}
                onSaved={(a) => setItems((list) => list.map((i) => (i.id === it.id ? { ...i, alt: a } : i)))}
                onRemoved={() => setItems((list) => list.filter((i) => i.id !== it.id))}
              />
            ))}
          </ul>
        ) : (
          <p className="a-empty">{q ? `Nothing matches “${q}”.` : "No files yet. Upload one or paste a link above."}</p>
        )}
      </section>
    </div>
  );
}
