"use client";

import { useState } from "react";
import { useFieldError } from "@/components/admin/form/editor-form";

export type FileRow = { id?: string; publicId: string; resourceType: "image" | "video" | "raw"; format: string; bytes: number | null; filename: string };

const MAX_BYTES = 100 * 1024 * 1024;

async function uploadPrivate(file: File): Promise<FileRow> {
  if (file.size > MAX_BYTES) throw new Error("Files can be up to 100 MB.");
  const sig = await fetch("/api/admin/shop/sign", { method: "POST" });
  if (!sig.ok) throw new Error(((await sig.json().catch(() => ({}))) as { error?: string }).error ?? "Could not start the upload.");
  const p = (await sig.json()) as Record<string, string>;
  const body = new FormData();
  body.set("file", file);
  body.set("api_key", p.apiKey!);
  body.set("timestamp", String(p.timestamp));
  body.set("folder", p.folder!);
  body.set("type", p.type!);
  body.set("signature", p.signature!);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${p.cloudName}/auto/upload`, { method: "POST", body });
  if (!res.ok) throw new Error("Cloudinary refused the upload.");
  const r = (await res.json()) as { public_id: string; resource_type: FileRow["resourceType"]; format?: string; bytes?: number };
  return { publicId: r.public_id, resourceType: r.resource_type, format: r.format ?? "", bytes: r.bytes ?? file.size, filename: file.name.slice(0, 120) };
}

const size = (b: number | null) => (b == null ? "" : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/**
 * The files a digital product delivers. They upload as private (authenticated) Cloudinary
 * assets; buyers only ever get a short-lived signed link after their order is granted.
 */
export function FilesField({ defaultValue }: { defaultValue: FileRow[] }) {
  const error = useFieldError("files");
  const [rows, setRows] = useState<FileRow[]>(defaultValue);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [pasted, setPasted] = useState("");

  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ padding: 0, marginBottom: 8 }}>Files to deliver</legend>
      <span className="a-hint">Private: never public on Cloudinary. Buyers get a download link by email once their order is granted.</span>
      <input type="hidden" name="files" value={JSON.stringify(rows)} />
      {rows.length ? (
        <ul style={{ display: "flex", flexDirection: "column", gap: 8, margin: 0, padding: 0, listStyle: "none" }}>
          {rows.map((r, i) => (
            <li key={r.id ?? r.publicId} className="a-pair" style={{ gridTemplateColumns: "minmax(0,1fr) auto auto" }}>
              <input
                className="input"
                aria-label={`File ${i + 1} name shown to buyers`}
                value={r.filename}
                maxLength={120}
                onChange={(e) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, filename: e.target.value } : x)))}
              />
              <span className="a-hint" style={{ overflowWrap: "anywhere", maxWidth: 260 }}>
                {r.publicId}
                {r.format ? `.${r.format}` : ""} {size(r.bytes)}
              </span>
              <button type="button" className="a-icon-btn" aria-label={`Remove file ${i + 1}`} onClick={() => setRows((xs) => xs.filter((_, j) => j !== i))}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="a-empty" style={{ margin: 0 }}>
          No file yet. A digital product can&apos;t be published without one.
        </p>
      )}
      <div className="a-row2">
        <label className="field">
          Upload a file
          <input
            className="input"
            type="file"
            disabled={busy || rows.length >= 10}
            style={{ paddingTop: 10 }}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              setBusy(true);
              setMsg("");
              try {
                const row = await uploadPrivate(f);
                setRows((xs) => [...xs, row]);
              } catch (err) {
                setMsg((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        <div className="field">
          <label htmlFor="paste-public-id">Or paste a private file&apos;s public ID</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input id="paste-public-id" className="input" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="shakilxvs/private/field-notes.pdf" style={{ flex: 1, minWidth: 0 }} />
            <button
              type="button"
              className="btn bs a-btn a-btn-sm"
              disabled={!pasted.trim()}
              onClick={() => {
                const raw = pasted.trim();
                const m = /^(.*)\.([a-z0-9]{1,10})$/i.exec(raw);
                const publicId = m ? m[1]! : raw;
                const format = m ? m[2]!.toLowerCase() : "";
                setRows((xs) => [...xs, { publicId, format, resourceType: /^(pdf|jpe?g|png|webp|gif)$/.test(format) ? "image" : /^(mp4|mov|webm)$/.test(format) ? "video" : "raw", bytes: null, filename: raw.split("/").pop()!.slice(0, 120) }]);
                setPasted("");
              }}
            >
              Add
            </button>
          </div>
        </div>
      </div>
      <p role="status" className={msg ? "a-err" : "a-hint"} style={{ margin: 0 }}>
        {busy ? "Uploading…" : msg}
      </p>
      {error ? <p className="a-err">{error}</p> : null}
    </fieldset>
  );
}
