import { signParams } from "@/modules/media/cloudinary";
import { t } from "@/modules/site/strings";

/**
 * Payment-proof files: checked by size and magic bytes (never by the browser's MIME type or
 * file name), then uploaded server-side to Cloudinary as an `authenticated` asset, so the file
 * has no public URL. Admins open it through a short-lived signed download link.
 */

/** Vercel caps a function request body at 4.5 MB; the rest of the form needs a little room. */
export const MAX_PROOF_BYTES = 4 * 1024 * 1024;

export type ProofKind = { mime: "image/png" | "image/jpeg" | "image/webp" | "application/pdf"; ext: "png" | "jpg" | "webp" | "pdf" };

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

/** The file's real type from its first bytes, or null when it isn't an allowed type. */
export function sniffProof(bytes: Uint8Array): ProofKind | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: "image/png", ext: "png" };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: "jpg" };
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return { mime: "image/webp", ext: "webp" };
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { mime: "application/pdf", ext: "pdf" };
  return null;
}

export type ProofCheck = { ok: true; kind: ProofKind; bytes: Uint8Array } | { ok: false; message: string };

/** `strings`: the payer-facing messages (Admin → Texts); defaults when omitted. */
export async function checkProofFile(file: File | null, strings: Partial<Record<string, string>> = {}): Promise<ProofCheck> {
  if (!file || file.size === 0) return { ok: false, message: t(strings, "pay.proof.err.file_missing") };
  if (file.size > MAX_PROOF_BYTES) return { ok: false, message: t(strings, "pay.proof.err.file_large") };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffProof(bytes);
  if (!kind) return { ok: false, message: t(strings, "pay.proof.err.file_type") };
  return { ok: true, kind, bytes };
}

export type StorageConfig = { cloud: string; apiKey: string; apiSecret: string; folder: string };

export type StoredProof = { publicId: string; format: string; bytes: number };

/**
 * Signed upload of a proof as an authenticated (private) Cloudinary asset. PDFs go up as
 * images too, so Cloudinary can render a preview page for the admin.
 */
export async function uploadProof(
  cfg: StorageConfig,
  file: { bytes: Uint8Array; kind: ProofKind },
  publicId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<StoredProof> {
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder: `${cfg.folder}/payment-proofs`, public_id: publicId, timestamp, type: "authenticated" };
  const body = new FormData();
  for (const [k, v] of Object.entries(params)) body.set(k, String(v));
  body.set("api_key", cfg.apiKey);
  body.set("signature", signParams(params, cfg.apiSecret));
  body.set("file", new Blob([file.bytes as BlobPart], { type: file.kind.mime }), `proof.${file.kind.ext}`);
  const res = await fetchImpl(`https://api.cloudinary.com/v1_1/${cfg.cloud}/image/upload`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as { public_id?: string; format?: string; bytes?: number };
  if (!res.ok || !data.public_id) throw new Error(`Cloudinary upload failed (${res.status})`);
  return { publicId: data.public_id, format: data.format ?? file.kind.ext, bytes: data.bytes ?? file.bytes.length };
}

/** Deletes a stored proof (when the claim it belonged to was refused). True if it is gone. */
export async function deleteProof(cfg: StorageConfig, publicId: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const params = { invalidate: "true", public_id: publicId, timestamp: Math.floor(Date.now() / 1000), type: "authenticated" };
  const body = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: cfg.apiKey, signature: signParams(params, cfg.apiSecret) });
  try {
    const res = await fetchImpl(`https://api.cloudinary.com/v1_1/${cfg.cloud}/image/destroy`, { method: "POST", body, signal: AbortSignal.timeout(15_000) });
    const d = (await res.json().catch(() => ({}))) as { result?: string };
    return res.ok && ["ok", "not found"].includes(String(d.result ?? "").toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Time-limited download link for a private proof (Cloudinary "private download URL").
 * Valid for `ttlSec` seconds; only the admin route hands it out.
 */
export function proofDownloadUrl(cfg: StorageConfig, asset: { publicId: string; format: string }, now = Date.now(), ttlSec = 300): string {
  const timestamp = Math.floor(now / 1000);
  const params = { expires_at: timestamp + ttlSec, format: asset.format, public_id: asset.publicId, timestamp, type: "authenticated" };
  const q = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: cfg.apiKey, signature: signParams(params, cfg.apiSecret) });
  return `https://api.cloudinary.com/v1_1/${cfg.cloud}/image/download?${q.toString()}`;
}
