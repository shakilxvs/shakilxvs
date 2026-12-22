/**
 * Pure pieces of the media library (no React, no network): which files are accepted, the
 * magic-number check, a small concurrency limiter for parallel uploads, selection and grid
 * keyboard helpers. Shared by the Dropzone, the picker and the media page; unit-tested.
 */

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
/** Files uploading at the same time; the rest wait their turn. */
export const MAX_PARALLEL_UPLOADS = 3;
/** Same cap as the server action (`updateMediaAlt`). */
export const MAX_ALT = 300;

/** "image" accepts pictures only (image fields); "any" also takes video and audio. */
export type UploadKind = "image" | "any";

const IMAGE_TYPES = /^image\/(jpeg|png|webp|gif|avif|svg\+xml)$/;
const MEDIA_TYPES = /^(image\/(jpeg|png|webp|gif|avif|svg\+xml)|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp4|wav|ogg|x-m4a))$/;

export const MESSAGES = {
  type: "Use a JPG, PNG, WebP, GIF, AVIF, SVG, MP4, WebM, MP3 or WAV file.",
  imageType: "Use a JPG, PNG, WebP, GIF, AVIF or SVG image.",
  size: "Files can be up to 15 MB.",
  contents: "That file's contents don't match its type.",
} as const;

/** A file the library will never take (wrong type, too big, contents don't match): retrying won't help. */
export class FileRejected extends Error {
  readonly retryable = false;
  constructor(message: string) {
    super(message);
    this.name = "FileRejected";
  }
}

/** Value for the file input's `accept` attribute. */
export function acceptFor(kind: UploadKind): string {
  const images = "image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml,.jpg,.jpeg,.png,.webp,.gif,.avif,.svg";
  return kind === "image" ? images : `${images},video/mp4,video/webm,video/quicktime,audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/x-m4a,.mp4,.webm,.mov,.mp3,.m4a,.wav,.ogg`;
}

/** Short list of formats for the drop zone hint. */
export function formatsHint(kind: UploadKind): string {
  return kind === "image" ? "JPG, PNG, WebP, GIF, AVIF or SVG" : "Images, MP4, WebM, MP3 or WAV";
}

/** Type and size check (synchronous, so a wrong file shows its error at once). Null when fine. */
export function checkFile(file: { type: string; size: number }, kind: UploadKind = "any"): string | null {
  if (kind === "image" ? !IMAGE_TYPES.test(file.type) : !MEDIA_TYPES.test(file.type)) {
    return kind === "image" ? MESSAGES.imageType : MESSAGES.type;
  }
  if (file.size > MAX_UPLOAD_BYTES) return MESSAGES.size;
  return null;
}

/**
 * True when the first bytes look like a file the library takes (magic numbers). SVG is text, so
 * it is checked on its first characters instead.
 */
export function matchesMagic(type: string, head: Uint8Array, textHead = ""): boolean {
  if (type === "image/svg+xml") return /<svg|<\?xml/i.test(textHead);
  const b = head.subarray(0, 16);
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  const ascii = String.fromCharCode(...b);
  return (
    hex.startsWith("ffd8ff") || // jpeg
    hex.startsWith("89504e47") || // png
    ascii.startsWith("GIF8") ||
    (ascii.startsWith("RIFF") && /WEBP|WAVE|AVI /.test(ascii.slice(8, 12))) ||
    ascii.slice(4, 8) === "ftyp" || // mp4, mov, m4a, avif
    hex.startsWith("1a45dfa3") || // webm
    ascii.startsWith("ID3") ||
    hex.startsWith("fffb") ||
    hex.startsWith("fff3") ||
    ascii.startsWith("OggS")
  );
}

/** Reads the first bytes of a file and checks them against its type. */
export async function sniffFile(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const text = file.type === "image/svg+xml" ? await file.slice(0, 512).text() : "";
  return matchesMagic(file.type, head, text);
}

/** Full check before an upload: type, size, then contents. Null when the file can go. */
export async function validateFile(file: Blob, kind: UploadKind = "any"): Promise<string | null> {
  return checkFile(file, kind) ?? ((await sniffFile(file)) ? null : MESSAGES.contents);
}

// ---------------------------------------------------------------- concurrency

export type Limiter = {
  /** Runs `task` when a slot is free. Rejects with an AbortError if `signal` aborts first. */
  run<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T>;
  readonly active: number;
  readonly waiting: number;
};

export function abortError(): Error {
  return new DOMException("The upload was cancelled.", "AbortError");
}

export function isAbort(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { name?: string }).name === "AbortError";
}

/** First in, first out, at most `max` tasks at once. A failed task frees its slot like a finished one. */
export function createLimiter(max: number): Limiter {
  const limit = Math.max(1, Math.floor(max));
  let active = 0;
  const queue: Array<() => void> = [];
  const pump = () => {
    while (active < limit && queue.length) queue.shift()!();
  };
  return {
    run<T>(task: () => Promise<T>, signal?: AbortSignal) {
      return new Promise<T>((resolve, reject) => {
        if (signal?.aborted) return reject(abortError());
        const start = () => {
          signal?.removeEventListener("abort", drop);
          active++;
          Promise.resolve()
            .then(task)
            .then(resolve, reject)
            .finally(() => {
              active--;
              pump();
            });
        };
        const drop = () => {
          const i = queue.indexOf(start);
          if (i >= 0) {
            queue.splice(i, 1);
            reject(abortError());
          }
        };
        signal?.addEventListener("abort", drop, { once: true });
        queue.push(start);
        pump();
      });
    },
    get active() {
      return active;
    },
    get waiting() {
      return queue.length;
    },
  };
}

// ---------------------------------------------------------------- upload list summary

export type UploadStatus = "queued" | "uploading" | "saving" | "done" | "error";

/** One line for the screen-reader status and the list header, e.g. "2 of 5 uploaded". */
export function uploadSummary(statuses: readonly UploadStatus[]): string {
  const total = statuses.length;
  if (!total) return "";
  const done = statuses.filter((s) => s === "done").length;
  const failed = statuses.filter((s) => s === "error").length;
  const busy = total - done - failed;
  if (busy) {
    if (!done && !failed) return `Uploading ${total} ${total === 1 ? "file" : "files"}`;
    return `${done} of ${total} uploaded${failed ? `, ${failed} failed` : ""}`;
  }
  if (!failed) return `${done} ${done === 1 ? "file" : "files"} uploaded`;
  if (!done) return `${failed} ${failed === 1 ? "upload" : "uploads"} failed`;
  return `${done} uploaded, ${failed} failed`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

/** The file name at the end of a stored path (`v123/folder/photo.jpg` -> `photo.jpg`). */
export function fileName(path: string): string {
  const last = path.split("/").pop() || path;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

// ---------------------------------------------------------------- selection and grid

type WithId = { id: string };

/** Click on a tile: single mode selects just it; multi mode toggles it, up to `max`. */
export function toggleSelected<T extends WithId>(selected: readonly T[], item: T, multiple: boolean, max = Infinity): T[] {
  if (!multiple) return [item];
  if (selected.some((s) => s.id === item.id)) return selected.filter((s) => s.id !== item.id);
  if (selected.length >= max) return [...selected];
  return [...selected, item];
}

/** A new upload is selected for you: alone in single mode, added (room permitting) in multi mode. */
export function addSelected<T extends WithId>(selected: readonly T[], item: T, multiple: boolean, max = Infinity): T[] {
  if (!multiple) return [item];
  if (selected.some((s) => s.id === item.id) || selected.length >= max) return [...selected];
  return [...selected, item];
}

/** `first` items lead (newest uploads), then `rest` without the ones already shown. */
export function prependUnique<T extends WithId>(first: readonly T[], rest: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const it of [...first, ...rest]) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
  }
  return out;
}

/** Same match as the server search (alt text or path, case-insensitive), for items added this session. */
export function matchesQuery(item: { alt: string; path: string }, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || item.alt.toLowerCase().includes(s) || item.path.toLowerCase().includes(s);
}

/** Arrow keys, Home and End in a grid of `count` tiles laid out `cols` wide. Null for other keys. */
export function gridMove(index: number, key: string, count: number, cols: number): number | null {
  if (count <= 0) return null;
  const c = Math.max(1, cols);
  const i = Math.min(Math.max(index, 0), count - 1);
  switch (key) {
    case "ArrowRight":
      return Math.min(count - 1, i + 1);
    case "ArrowLeft":
      return Math.max(0, i - 1);
    case "ArrowDown":
      return i + c < count ? i + c : i;
    case "ArrowUp":
      return i - c >= 0 ? i - c : i;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
