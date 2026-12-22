import { randomUUID } from "node:crypto";
import { signParams } from "@/modules/media/cloudinary";
import { LIMITS } from "./constants";

/**
 * Task attachments on Cloudinary, private (`authenticated` delivery). Vercel caps request bodies,
 * so the browser uploads straight to Cloudinary with a signature we issue for one exact
 * public id (D-015). Registering the upload then re-checks it on Cloudinary's side: size and
 * type from the Admin API, and the first bytes of the file against its extension (the
 * XVSTask magic-byte table). A file that fails is deleted again.
 */

export type ResourceType = "image" | "raw";
type Rule = { resource: ResourceType; mime: string[]; check: (b: Uint8Array) => boolean };

const starts = (b: Uint8Array, sig: number[], at = 0) => b.length >= at + sig.length && sig.every((v, i) => b[at + i] === v);
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const textish = (b: Uint8Array) => b.length > 0 && !b.subarray(0, Math.min(b.length, 4096)).includes(0);

/** Allowed types (no video or audio), as in XVSTask TASK_ATTACHMENT_TYPES. */
export const ATTACHMENT_TYPES: Record<string, Rule> = {
  ".jpg": { resource: "image", mime: ["image/jpeg"], check: (b) => starts(b, [0xff, 0xd8, 0xff]) },
  ".jpeg": { resource: "image", mime: ["image/jpeg"], check: (b) => starts(b, [0xff, 0xd8, 0xff]) },
  ".png": { resource: "image", mime: ["image/png"], check: (b) => starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  ".gif": { resource: "image", mime: ["image/gif"], check: (b) => b.length >= 6 && ["GIF87a", "GIF89a"].includes(ascii(b, 0, 6)) },
  ".webp": { resource: "image", mime: ["image/webp"], check: (b) => b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP" },
  ".pdf": { resource: "raw", mime: ["application/pdf", "application/octet-stream"], check: (b) => b.length >= 5 && ascii(b, 0, 5) === "%PDF-" },
  ".docx": { resource: "raw", mime: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip", "application/octet-stream"], check: (b) => starts(b, ZIP) },
  ".xlsx": { resource: "raw", mime: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/zip", "application/octet-stream"], check: (b) => starts(b, ZIP) },
  ".pptx": { resource: "raw", mime: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/zip", "application/octet-stream"], check: (b) => starts(b, ZIP) },
  ".doc": { resource: "raw", mime: ["application/msword", "application/octet-stream"], check: (b) => starts(b, OLE) },
  ".xls": { resource: "raw", mime: ["application/vnd.ms-excel", "application/octet-stream"], check: (b) => starts(b, OLE) },
  ".ppt": { resource: "raw", mime: ["application/vnd.ms-powerpoint", "application/octet-stream"], check: (b) => starts(b, OLE) },
  ".csv": { resource: "raw", mime: ["text/csv", "application/csv", "application/vnd.ms-excel", "text/plain", "application/octet-stream"], check: textish },
  ".txt": { resource: "raw", mime: ["text/plain", "application/octet-stream"], check: textish },
};

export const ACCEPT = Object.keys(ATTACHMENT_TYPES).join(",");

export class AttachmentError extends Error {}

export type FileClaim = { fileName: string; extension: string; mimeType: string; resource: ResourceType; size: number };

/** Checks what the browser says about the file before we sign anything. */
export function checkFileClaim(input: { fileName: string; size: number; mimeType: string }): FileClaim {
  if (!Number.isFinite(input.size) || input.size <= 0) throw new AttachmentError("Choose a non-empty file.");
  if (input.size > LIMITS.attachmentBytes) throw new AttachmentError("Each attachment must be 10 MB or smaller.");
  const base = String(input.fileName ?? "")
    .split(/[\\/]/)
    .pop()!
    .replace(/[\0\r\n]/g, "")
    .trim()
    .slice(0, 180);
  if (!base || base === "." || base === "..") throw new AttachmentError("The file name is not valid.");
  const dot = base.lastIndexOf(".");
  const extension = dot > 0 ? base.slice(dot).toLowerCase() : "";
  const rule = ATTACHMENT_TYPES[extension];
  if (!rule) throw new AttachmentError("Unsupported file type. Upload images, PDF, Excel, Word, PowerPoint, CSV or TXT files only.");
  const mime = String(input.mimeType || "application/octet-stream").split(";")[0].trim().toLowerCase();
  if (!rule.mime.includes(mime)) throw new AttachmentError("The file type does not match its name.");
  return {
    fileName: base,
    extension,
    mimeType: rule.resource === "image" ? mime : mime === "application/octet-stream" ? rule.mime[0] : mime,
    resource: rule.resource,
    size: input.size,
  };
}

/** True when the first bytes match the extension's format. */
export function magicMatches(extension: string, head: Uint8Array): boolean {
  return ATTACHMENT_TYPES[extension]?.check(head) ?? false;
}

export type CloudinaryCfg = { cloud: string; apiKey: string; apiSecret: string; folder: string };

/** Every attachment of a task lives under this prefix; register refuses anything else. */
export const taskPrefix = (cfg: CloudinaryCfg, taskId: string) => `${cfg.folder}/work-attachments/${taskId}/`;

export type SignedUpload = {
  url: string;
  fields: { api_key: string; public_id: string; timestamp: string; type: "authenticated"; signature: string };
};

/** One-use upload signature bound to a fresh public id under the task's prefix (valid ~1 hour). */
export function signUpload(cfg: CloudinaryCfg, taskId: string, claim: FileClaim, now = Date.now()): SignedUpload {
  // Raw files keep their extension in the public id (Cloudinary serves raw files by full name).
  const publicId = `${taskPrefix(cfg, taskId)}${randomUUID()}${claim.resource === "raw" ? claim.extension : ""}`;
  const timestamp = String(Math.floor(now / 1000));
  const params = { public_id: publicId, timestamp, type: "authenticated" as const };
  return {
    url: `https://api.cloudinary.com/v1_1/${cfg.cloud}/${claim.resource}/upload`,
    fields: { api_key: cfg.apiKey, ...params, signature: signParams(params, cfg.apiSecret) },
  };
}

export type RemoteAsset = { assetId: string; publicId: string; bytes: number; format: string | null; version: number | null; resourceType: ResourceType; type: string };

const basic = (cfg: CloudinaryCfg) => `Basic ${Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString("base64")}`;

/** Admin API (read-only): the asset as Cloudinary stored it, or null when it doesn't exist. */
export async function fetchAsset(
  cfg: CloudinaryCfg,
  resource: ResourceType,
  publicId: string,
  fetchImpl: typeof fetch = fetch,
  delivery: "authenticated" | "upload" = "authenticated",
): Promise<RemoteAsset | null> {
  const url = `https://api.cloudinary.com/v1_1/${cfg.cloud}/resources/${resource}/${delivery}/${publicId.split("/").map(encodeURIComponent).join("/")}`;
  const res = await fetchImpl(url, { headers: { Authorization: basic(cfg) }, signal: AbortSignal.timeout(15_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new AttachmentError(`Cloudinary could not be checked (${res.status}). Try again.`);
  const d = (await res.json()) as { asset_id?: string; public_id?: string; bytes?: number; format?: string; version?: number; resource_type?: string; type?: string };
  if (!d.asset_id || !d.public_id) return null;
  return {
    assetId: d.asset_id,
    publicId: d.public_id,
    bytes: Number(d.bytes ?? 0),
    format: d.format ?? null,
    version: d.version ?? null,
    resourceType: d.resource_type === "raw" ? "raw" : "image",
    type: d.type ?? "",
  };
}

/** Time-limited private download link (`attachment` forces a download instead of opening inline). */
export function downloadUrl(
  cfg: CloudinaryCfg,
  a: { publicId: string; resourceType: string; format: string | null },
  opts: { attachment?: boolean; ttlSec?: number; now?: number } = {},
): string {
  const timestamp = Math.floor((opts.now ?? Date.now()) / 1000);
  const params: Record<string, string | number> = {
    public_id: a.publicId,
    timestamp,
    expires_at: timestamp + (opts.ttlSec ?? 600),
    type: "authenticated",
  };
  if (a.resourceType === "image" && a.format) params.format = a.format;
  if (opts.attachment) params.attachment = "true";
  const q = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: cfg.apiKey, signature: signParams(params, cfg.apiSecret) });
  return `https://api.cloudinary.com/v1_1/${cfg.cloud}/${a.resourceType === "raw" ? "raw" : "image"}/download?${q.toString()}`;
}

/** The first bytes of a stored file (stops reading early; the file can be 10 MB). */
export async function fetchHead(url: string, max = 4096, fetchImpl: typeof fetch = fetch): Promise<Uint8Array> {
  const res = await fetchImpl(url, { headers: { Range: `bytes=0-${max - 1}` }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok || !res.body) throw new AttachmentError(`The uploaded file could not be read back (${res.status}).`);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < max) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.length;
  }
  await reader.cancel().catch(() => {});
  const out = new Uint8Array(Math.min(total, max));
  let at = 0;
  for (const c of chunks) {
    const part = c.subarray(0, out.length - at);
    out.set(part, at);
    at += part.length;
    if (at >= out.length) break;
  }
  return out;
}

/** Deletes a private asset. True when Cloudinary confirms it is gone ("ok" or "not found"). */
export async function destroyAsset(
  cfg: CloudinaryCfg,
  a: { publicId: string; resourceType: string },
  fetchImpl: typeof fetch = fetch,
  delivery: "authenticated" | "upload" = "authenticated",
): Promise<boolean> {
  const params = { invalidate: "true", public_id: a.publicId, timestamp: Math.floor(Date.now() / 1000), type: delivery };
  const body = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: cfg.apiKey, signature: signParams(params, cfg.apiSecret) });
  try {
    const res = await fetchImpl(`https://api.cloudinary.com/v1_1/${cfg.cloud}/${a.resourceType === "raw" ? "raw" : "image"}/destroy`, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(15_000),
    });
    const d = (await res.json().catch(() => ({}))) as { result?: string };
    return res.ok && ["ok", "not found"].includes(String(d.result ?? "").toLowerCase());
  } catch {
    return false;
  }
}

/** Human file size. */
export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function attachmentKind(fileName: string): "image" | "pdf" | "text" | "office" | "file" {
  const ext = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".gif", ".webp"].includes(ext)) return "image";
  if (ext === ".pdf") return "pdf";
  if ([".txt", ".csv"].includes(ext)) return "text";
  if ([".docx", ".xlsx", ".pptx", ".doc", ".xls", ".ppt"].includes(ext)) return "office";
  return "file";
}
