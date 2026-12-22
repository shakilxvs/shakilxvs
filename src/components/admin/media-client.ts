"use client";

import { addMediaByUrl, registerUpload, type MediaItem } from "@/modules/media/actions";
import { CLOUD_BASE, normalizeCloudUrl } from "@/lib/cloudinary-cloud";
import { abortError, FileRejected, validateFile, type UploadKind } from "./media/upload-core";

export type UploadPhase = "signing" | "uploading" | "saving";

export type UploadOptions = {
  /** "image" refuses video and audio (image fields). Default "any". */
  kind?: UploadKind;
  /** Fraction of the file sent to Cloudinary, 0 to 1. */
  onProgress?: (fraction: number) => void;
  onPhase?: (phase: UploadPhase) => void;
  /** Aborts the signing request or the transfer. Once the file is being saved it can't be undone. */
  signal?: AbortSignal;
};

/** Cloudinary's own error message, when its response carries one. */
function cloudinaryMessage(body: unknown): string | null {
  const msg = (body as { error?: { message?: unknown } } | null)?.error?.message;
  return typeof msg === "string" && msg.trim() ? msg.trim().slice(0, 200) : null;
}

/** POSTs the form to Cloudinary with XMLHttpRequest, which (unlike fetch) reports upload progress. */
function sendToCloudinary(url: string, body: FormData, opts: UploadOptions): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    const done = () => opts.signal?.removeEventListener("abort", abort);
    xhr.open("POST", url);
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) opts.onProgress?.(Math.min(1, e.loaded / e.total));
    };
    xhr.onload = () => {
      done();
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response) return resolve(xhr.response);
      const detail = cloudinaryMessage(xhr.response);
      reject(new Error(detail ? `Cloudinary refused the upload: ${detail}` : "Cloudinary refused the upload."));
    };
    xhr.onerror = () => {
      done();
      reject(new Error("The upload was interrupted. Check the connection and try again."));
    };
    xhr.ontimeout = xhr.onerror;
    xhr.onabort = () => {
      done();
      reject(abortError());
    };
    opts.signal?.addEventListener("abort", abort, { once: true });
    xhr.send(body);
  });
}

/**
 * Signed direct upload: our endpoint signs, the browser sends the file to Cloudinary (with
 * progress), then the result is registered in the library. Throws `FileRejected` for a file the
 * library won't take (type, size, contents) and an AbortError when cancelled.
 */
export async function uploadFile(file: File, alt = "", opts: UploadOptions = {}): Promise<MediaItem> {
  const problem = await validateFile(file, opts.kind ?? "any");
  if (problem) throw new FileRejected(problem);
  if (opts.signal?.aborted) throw abortError();
  opts.onPhase?.("signing");
  const sig = await fetch("/api/admin/media/sign", { method: "POST", signal: opts.signal });
  if (!sig.ok) throw new Error(((await sig.json().catch(() => ({}))) as { error?: string }).error ?? "Could not start the upload.");
  const { cloudName, apiKey, folder, allowedFormats, timestamp, signature } = (await sig.json()) as Record<string, string>;
  const body = new FormData();
  body.set("file", file);
  body.set("api_key", apiKey);
  body.set("timestamp", String(timestamp));
  body.set("folder", folder);
  body.set("allowed_formats", allowedFormats);
  body.set("signature", signature);
  opts.onPhase?.("uploading");
  opts.onProgress?.(0);
  const uploaded = await sendToCloudinary(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, body, opts);
  opts.onProgress?.(1);
  opts.onPhase?.("saving");
  const result = await registerUpload({ ...(uploaded as Record<string, unknown>), alt });
  if (!result.ok) throw new Error(result.message);
  return result.item;
}

/** Natural size of an image URL (for pasted links), or null. */
export function imageSize(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const t = setTimeout(() => resolve(null), 8000);
    img.onload = () => {
      clearTimeout(t);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      clearTimeout(t);
      resolve(null);
    };
    img.src = url;
  });
}

/** Adds a pasted Cloudinary link (or `v123/folder/x.jpg` path) to the library. */
export async function addPasted(url: string, alt = ""): Promise<MediaItem> {
  const link = url.trim();
  const size = /\.(mp4|webm|mov|mp3|wav|m4a|ogg)$/i.test(link) ? null : await imageSize(toUrl(link));
  const result = await addMediaByUrl({ url: link, alt, ...(size ?? {}) });
  if (!result.ok) throw new Error(result.message);
  return result.item;
}

function toUrl(s: string) {
  return /^v\d+\//.test(s) ? `${CLOUD_BASE}/${s}` : s;
}

/** A small cropped thumbnail URL for an item (images only; "" for video, audio and files). */
export function thumbUrl(item: { url: string; kind: string }, width = 240, height = 168) {
  if (item.kind !== "image") return "";
  return normalizeCloudUrl(item.url).replace("/image/upload/", `/image/upload/c_fill,w_${width},h_${height},f_auto,q_auto/`);
}
