"use client";

import { addMediaByUrl, registerUpload, type MediaItem } from "@/modules/media/actions";
import { CLOUD_BASE, normalizeCloudUrl } from "@/lib/cloudinary-cloud";

const MAX_BYTES = 15 * 1024 * 1024;
const ACCEPT = /^(image\/(jpeg|png|webp|gif|avif|svg\+xml)|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp4|wav|ogg|x-m4a))$/;

/** Reads the first bytes to confirm the file is what its type claims (magic numbers). */
async function sniff(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  const ascii = String.fromCharCode(...b);
  if (file.type === "image/svg+xml") return /<svg|<\?xml/i.test(await file.slice(0, 512).text());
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

/** Signed direct upload: our endpoint signs, the browser sends the file to Cloudinary, we register it. */
export async function uploadFile(file: File, alt: string): Promise<MediaItem> {
  if (!ACCEPT.test(file.type)) throw new Error("Use a JPG, PNG, WebP, GIF, AVIF, SVG, MP4, WebM, MP3 or WAV file.");
  if (file.size > MAX_BYTES) throw new Error("Files can be up to 15 MB.");
  if (!(await sniff(file))) throw new Error("That file's contents don't match its type.");
  const sig = await fetch("/api/admin/media/sign", { method: "POST" });
  if (!sig.ok) throw new Error(((await sig.json().catch(() => ({}))) as { error?: string }).error ?? "Could not start the upload.");
  const { cloudName, apiKey, folder, allowedFormats, timestamp, signature } = (await sig.json()) as Record<string, string>;
  const body = new FormData();
  body.set("file", file);
  body.set("api_key", apiKey);
  body.set("timestamp", String(timestamp));
  body.set("folder", folder);
  body.set("allowed_formats", allowedFormats);
  body.set("signature", signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, { method: "POST", body });
  if (!res.ok) throw new Error("Cloudinary refused the upload.");
  const result = await registerUpload({ ...(await res.json()), alt });
  if (!result.ok) throw new Error(result.message);
  return result.item;
}

/** Natural size of an image URL (for pasted links), or null. */
export function imageSize(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function addPasted(url: string, alt: string): Promise<MediaItem> {
  const parsedUrl = /^v\d+\//.test(url.trim()) ? url.trim() : url.trim();
  const size = /\.(mp4|webm|mov|mp3|wav|m4a|ogg)$/i.test(parsedUrl) ? null : await imageSize(toUrl(parsedUrl));
  const result = await addMediaByUrl({ url: parsedUrl, alt, ...(size ?? {}) });
  if (!result.ok) throw new Error(result.message);
  return result.item;
}

function toUrl(s: string) {
  return /^v\d+\//.test(s) ? `${CLOUD_BASE}/${s}` : s;
}

/** A small thumbnail URL for an item (images only). */
export function thumbUrl(item: { url: string; kind: string }) {
  if (item.kind !== "image") return "";
  return normalizeCloudUrl(item.url).replace("/image/upload/", "/image/upload/c_fill,w_240,h_168,f_auto,q_auto/");
}
