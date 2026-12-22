"use client";

import "./media.css";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { MediaItem } from "@/modules/media/actions";
import { uploadFile, type UploadPhase } from "../media-client";
import { AltEditor } from "./alt-editor";
import { Icon, KindIcon } from "./icons";
import {
  acceptFor,
  checkFile,
  createLimiter,
  FileRejected,
  formatBytes,
  formatsHint,
  isAbort,
  MAX_PARALLEL_UPLOADS,
  uploadSummary,
  type UploadKind,
  type UploadStatus,
} from "./upload-core";

type Entry = {
  key: string;
  file: File;
  name: string;
  /** Object URL for an instant local thumbnail (images only); revoked when the row goes. */
  preview: string | null;
  status: UploadStatus;
  progress: number;
  error?: string;
  retryable?: boolean;
  item?: MediaItem;
};

export type DropzoneProps = {
  /** False when Cloudinary's API key or secret is missing: the zone explains and takes nothing. */
  uploads: boolean;
  /** Cloudinary cloud name, named in the "uploads are off" explanation. */
  cloud?: string;
  /** "image" takes pictures only. Default "any". */
  kind?: UploadKind;
  /** One-line version, for when a library is already showing underneath. */
  compact?: boolean;
  /** Listen for files dropped anywhere on the window and images pasted from the clipboard. Default true. */
  active?: boolean;
  /** A file finished uploading and is in the library. */
  onUploaded?: (item: MediaItem) => void;
  /** Alt text was saved for a file uploaded here. */
  onAltSaved?: (item: MediaItem) => void;
};

let seq = 0;
const nextKey = () => `up-${Date.now().toString(36)}-${++seq}`;

/** Pasted screenshots all arrive as "image.png": give them a name worth showing. */
function displayName(f: File, pasted: boolean) {
  if (pasted && /^image\.\w+$/i.test(f.name)) {
    const t = new Date();
    const hh = String(t.getHours()).padStart(2, "0");
    const mm = String(t.getMinutes()).padStart(2, "0");
    const ss = String(t.getSeconds()).padStart(2, "0");
    return `Pasted image ${hh}.${mm}.${ss}.${f.name.split(".").pop()}`;
  }
  return f.name || "Untitled file";
}

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");

/**
 * The media library's upload area: drop files (anywhere on the window while active), browse, or
 * paste images from the clipboard. Up to three files upload at once, each with a local thumbnail,
 * progress, clear errors, retry and remove. Finished uploads get an inline alt text field.
 */
export function Dropzone({ uploads, cloud, kind = "any", compact = false, active = true, onUploaded, onAltSaved }: DropzoneProps) {
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [limiter] = useState(() => createLimiter(MAX_PARALLEL_UPLOADS));
  const [entries, setEntries] = useState<Entry[]>([]);
  const [dragging, setDragging] = useState(false);
  const [announce, setAnnounce] = useState("");
  const controllers = useRef(new Map<string, AbortController>());
  const previews = useRef(new Set<string>());
  const callbacks = useRef({ onUploaded, onAltSaved });
  const enabled = uploads;

  useEffect(() => {
    callbacks.current = { onUploaded, onAltSaved };
  }, [onUploaded, onAltSaved]);

  // Leaving (the picker closes, the page changes): cancel waiting and transferring files and free
  // the thumbnails. A file already being saved can't be stopped and still lands in the library.
  useEffect(() => {
    const ctl = controllers.current;
    const urls = previews.current;
    return () => {
      for (const c of ctl.values()) c.abort();
      for (const u of urls) URL.revokeObjectURL(u);
      urls.clear();
    };
  }, []);

  const patch = useCallback((key: string, p: Partial<Entry>) => {
    setEntries((list) => list.map((e) => (e.key === key ? { ...e, ...p } : e)));
  }, []);

  const start = useCallback(
    (entry: Pick<Entry, "key" | "file" | "name">) => {
      const ctl = new AbortController();
      controllers.current.set(entry.key, ctl);
      let shown = -1;
      limiter
        .run(() => {
          patch(entry.key, { status: "uploading", progress: 0 });
          return uploadFile(entry.file, "", {
            kind,
            signal: ctl.signal,
            onPhase: (phase: UploadPhase) => {
              if (phase === "saving") patch(entry.key, { status: "saving", progress: 1 });
            },
            onProgress: (f) => {
              // Re-render on whole percents only.
              const pct = Math.round(f * 100);
              if (pct === shown) return;
              shown = pct;
              patch(entry.key, { progress: f });
            },
          });
        }, ctl.signal)
        .then((item) => {
          patch(entry.key, { status: "done", progress: 1, item });
          setAnnounce(`${entry.name} uploaded. You can add its alt text now.`);
          callbacks.current.onUploaded?.(item);
        })
        .catch((e: unknown) => {
          if (isAbort(e)) return;
          const message = e instanceof Error && e.message ? e.message : "The upload failed. Try again.";
          patch(entry.key, { status: "error", error: message, retryable: !(e instanceof FileRejected) });
          setAnnounce(`${entry.name} did not upload. ${message}`);
        })
        .finally(() => {
          if (controllers.current.get(entry.key) === ctl) controllers.current.delete(entry.key);
        });
    },
    [kind, limiter, patch],
  );

  const addFiles = useCallback(
    (files: File[], pasted = false) => {
      if (!files.length) return;
      if (!enabled) {
        setAnnounce("Uploads are off, so the file was not added. Import it with a Cloudinary link instead.");
        return;
      }
      const fresh: Entry[] = files.map((file) => {
        const problem = checkFile(file, kind);
        const preview = !problem && file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
        if (preview) previews.current.add(preview);
        return {
          key: nextKey(),
          file,
          name: displayName(file, pasted),
          preview,
          status: problem ? "error" : "queued",
          progress: 0,
          error: problem ?? undefined,
          retryable: problem ? false : undefined,
        };
      });
      setEntries((list) => [...fresh, ...list]);
      const ok = fresh.filter((e) => e.status === "queued");
      const bad = fresh.length - ok.length;
      setAnnounce(
        bad
          ? `${ok.length ? `Uploading ${ok.length} ${ok.length === 1 ? "file" : "files"}. ` : ""}${bad} ${bad === 1 ? "file can't" : "files can't"} be uploaded.`
          : `Uploading ${ok.length} ${ok.length === 1 ? "file" : "files"}.`,
      );
      for (const e of ok) start(e);
    },
    [enabled, kind, start],
  );

  // Drop anywhere while active (the open picker, the media page), and paste images.
  useEffect(() => {
    if (!active) return;
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = enabled ? "copy" : "none";
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      // Never let the browser open a dropped file in place of the admin.
      e.preventDefault();
      depth = 0;
      setDragging(false);
      addFiles(Array.from(e.dataTransfer?.files ?? []));
    };
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (!files.length) return;
      // Text pasted into a field stays text, even when the clipboard also carries a picture.
      const target = e.target instanceof Element ? e.target : null;
      const editable = target?.closest("input, textarea, [contenteditable]:not([contenteditable='false'])");
      if (editable && e.clipboardData?.types.includes("text/plain")) return;
      e.preventDefault();
      addFiles(files, true);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    document.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      document.removeEventListener("paste", paste);
    };
  }, [active, enabled, addFiles]);

  const remove = (key: string) => {
    controllers.current.get(key)?.abort();
    controllers.current.delete(key);
    setEntries((list) => {
      const gone = list.find((e) => e.key === key);
      if (gone?.preview) {
        URL.revokeObjectURL(gone.preview);
        previews.current.delete(gone.preview);
      }
      return list.filter((e) => e.key !== key);
    });
  };

  const retry = (e: Entry) => {
    patch(e.key, { status: "queued", progress: 0, error: undefined });
    setAnnounce(`Retrying ${e.name}.`);
    start(e);
  };

  const clearFinished = () => {
    for (const e of entries) if (e.status === "done") remove(e.key);
  };

  const browse = () => {
    if (enabled) inputRef.current?.click();
  };

  const summary = uploadSummary(entries.map((e) => e.status));
  const finished = entries.filter((e) => e.status === "done").length;

  return (
    <div className="mz-dz">
      <div
        className="mz-drop"
        data-compact={compact || undefined}
        data-dragging={(dragging && enabled) || undefined}
        data-disabled={!enabled || undefined}
        onClick={(e) => {
          // The whole zone opens the file chooser; the button inside is the keyboard way in.
          if (e.target === e.currentTarget || !(e.target as Element).closest("button, a, input")) browse();
        }}
      >
        <span className="mz-drop-icon" aria-hidden="true">
          <Icon name={enabled ? "upload" : "lock"} size={compact ? 18 : 22} />
        </span>
        <div className="mz-drop-text">
          {enabled ? (
            <>
              <p className="mz-drop-title">
                {dragging ? (
                  "Drop to upload"
                ) : (
                  <>
                    Drop files here, or{" "}
                    <button type="button" className="mz-browse" aria-describedby={hintId} onClick={browse}>
                      browse<span className="sr-only"> files</span>
                    </button>
                  </>
                )}
              </p>
              <p id={hintId} className="mz-drop-hint">
                {formatsHint(kind)}, up to 15 MB each. You can also paste an image.
              </p>
            </>
          ) : (
            <>
              <p className="mz-drop-title">Uploads are off</p>
              <p className="mz-drop-hint">
                Uploading needs the Cloudinary API key and secret on the server. Until they are set, import files with a Cloudinary link
                {cloud ? ` from the ${cloud} account` : ""}.
              </p>
            </>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          tabIndex={-1}
          accept={acceptFor(kind)}
          disabled={!enabled}
          aria-label="Upload files"
          onChange={(e) => {
            addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>

      {entries.length ? (
        <div className="mz-ups">
          <div className="mz-ups-h">
            <span>{summary}</span>
            {finished ? (
              <button type="button" className="mz-text-btn" onClick={clearFinished}>
                Clear finished
              </button>
            ) : null}
          </div>
          <ul className="mz-uploads" aria-label="Uploads">
            {entries.map((e) => (
              <UploadRow
                key={e.key}
                entry={e}
                onRemove={() => remove(e.key)}
                onRetry={() => retry(e)}
                onAltSaved={(alt) => {
                  if (!e.item) return;
                  const item = { ...e.item, alt };
                  patch(e.key, { item });
                  callbacks.current.onAltSaved?.(item);
                }}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function UploadRow({ entry: e, onRemove, onRetry, onAltSaved }: { entry: Entry; onRemove: () => void; onRetry: () => void; onAltSaved: (alt: string) => void }) {
  const pct = Math.round(e.progress * 100);
  const kind: MediaItem["kind"] = e.file.type.startsWith("video/") ? "video" : e.file.type.startsWith("audio/") ? "audio" : e.file.type.startsWith("image/") ? "image" : "raw";
  const meta =
    e.status === "queued"
      ? "Waiting…"
      : e.status === "uploading"
        ? `${pct}% · ${formatBytes(e.file.size)}`
        : e.status === "saving"
          ? "Saving to the library…"
          : e.status === "done"
            ? `Uploaded · ${formatBytes(e.file.size)}`
            : null;
  return (
    <li className="mz-up" data-status={e.status}>
      <span className="mz-up-thumb" aria-hidden="true">
        {e.preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local object URL preview of the file being uploaded
          <img src={e.preview} alt="" />
        ) : (
          <KindIcon kind={kind} size={20} />
        )}
        {e.status === "done" ? (
          <span className="mz-up-ok">
            <Icon name="check" size={12} />
          </span>
        ) : null}
      </span>
      <div className="mz-up-main">
        <div className="mz-up-line">
          <span className="mz-up-name" title={e.name}>
            {e.name}
          </span>
          {meta ? <span className="mz-up-meta">{meta}</span> : null}
        </div>
        {e.status === "uploading" || e.status === "saving" || e.status === "queued" ? (
          <div
            className="mz-bar"
            role="progressbar"
            aria-label={`Uploading ${e.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={e.status === "queued" ? 0 : pct}
            data-indeterminate={e.status === "saving" || undefined}
          >
            <span style={{ transform: `scaleX(${e.status === "queued" ? 0 : e.progress})` }} />
          </div>
        ) : null}
        {e.status === "error" ? <p className="mz-up-err">{e.error}</p> : null}
        {e.status === "done" && e.item ? <AltEditor id={e.item.id} alt={e.item.alt} name={e.name} kind={e.item.kind} onSaved={onAltSaved} /> : null}
      </div>
      <div className="mz-up-actions">
        {e.status === "error" && e.retryable ? (
          <button type="button" className="a-icon-btn" onClick={onRetry} aria-label={`Retry ${e.name}`} title="Retry">
            <Icon name="retry" size={17} />
          </button>
        ) : null}
        {e.status !== "saving" ? (
          <button
            type="button"
            className="a-icon-btn"
            onClick={onRemove}
            aria-label={`${e.status === "done" ? "Dismiss" : e.status === "error" ? "Remove" : "Cancel"} ${e.name}`}
            title={e.status === "done" ? "Dismiss (the file stays in the library)" : e.status === "error" ? "Remove" : "Cancel upload"}
          >
            <Icon name="close" size={17} />
          </button>
        ) : null}
      </div>
    </li>
  );
}
