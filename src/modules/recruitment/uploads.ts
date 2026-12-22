import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { signParams } from "@/modules/media/cloudinary";
import { ALL_FILE_FORMATS, FILE_GROUPS, FILE_KINDS, type FileKind, type UploadRef } from "./form-schema";

/**
 * Private applicant files on Cloudinary (no SDK).
 *
 * 1. The apply page asks /api/careers/upload for a signature. We pick the public id, fix the
 *    delivery type to `authenticated` (never public) and the allowed formats, and return an
 *    HMAC ticket naming that public id. One signature = one file, valid for an hour.
 * 2. The browser uploads straight to Cloudinary (Vercel's body limit never applies).
 * 3. On submit we check the ticket, and Cloudinary's own response signature, before the file
 *    is attached to the application.
 * 4. The owner opens a file through a private download URL that expires in 5 minutes.
 */

export type CloudinaryKeys = { cloud: string; apiKey: string; apiSecret: string; folder: string };

const TICKET_TTL_S = 60 * 60;
export const DOWNLOAD_TTL_S = 5 * 60;

/** p: public id; f: formats Cloudinary was told to allow (older tickets carry a kind, k); e: expiry. */
type Ticket = { p: string; f?: string[]; k?: FileKind; e: number };

/** Formats an older kind allowed. */
const kindFormats = (k: FileKind) => FILE_KINDS[k].groups.flatMap((g) => [...FILE_GROUPS[g].formats]);

/** Cleans a requested format list: known extensions only, sorted, at least one (PDF and Word otherwise). */
export function uploadFormats(requested: unknown): string[] {
  const list = Array.isArray(requested) ? requested.map((x) => String(x).toLowerCase()) : [];
  const ok = [...new Set(list.filter((x) => ALL_FILE_FORMATS.includes(x)))].sort();
  return ok.length ? ok : kindFormats("documents").sort();
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const hmac = (body: string, secret: string) => createHmac("sha256", secret).update(`upload-ticket:${body}`).digest("base64url");

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Signed params for one private upload, plus the ticket the browser hands back on submit. */
export function signApplicantUpload(keys: CloudinaryKeys, formats: string[], ticketSecret: string, now = Date.now()) {
  const allowed = uploadFormats(formats);
  const timestamp = Math.floor(now / 1000);
  const publicId = `${keys.folder}/applications/${randomUUID()}`;
  const params = {
    public_id: publicId,
    timestamp,
    type: "authenticated",
    allowed_formats: allowed.join(","),
    // A signature lives an hour: it must not replace the file after the application is in.
    overwrite: "false",
  };
  const signature = signParams(params, keys.apiSecret);
  const body = b64(JSON.stringify({ p: publicId, f: allowed, e: timestamp + TICKET_TTL_S } satisfies Ticket));
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${keys.cloud}/auto/upload`,
    fields: { ...params, timestamp: String(timestamp), api_key: keys.apiKey, signature },
    ticket: `${body}.${hmac(body, ticketSecret)}`,
  };
}

export type UploadCheck = { ok: true } | { ok: false; reason: string };

/** Checks one reported upload: our ticket, its expiry, that the question takes every format it allowed, and Cloudinary's signature. */
export function verifyApplicantUpload(
  ref: UploadRef,
  fieldFormats: readonly string[],
  keys: Pick<CloudinaryKeys, "apiSecret">,
  ticketSecret: string,
  now = Date.now(),
): UploadCheck {
  const [body, mac] = ref.ticket.split(".");
  if (!body || !mac || !safeEqual(mac, hmac(body, ticketSecret))) return { ok: false, reason: "bad-ticket" };
  let t: Ticket;
  try {
    t = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Ticket;
  } catch {
    return { ok: false, reason: "bad-ticket" };
  }
  if (t.p !== ref.publicId) return { ok: false, reason: "wrong-file" };
  // The ticket only has to be live when the upload is attached; give slow forms an extra day.
  if (t.e + 24 * 60 * 60 < Math.floor(now / 1000)) return { ok: false, reason: "expired" };
  const allowed = Array.isArray(t.f) ? t.f : t.k && t.k in FILE_KINDS ? kindFormats(t.k) : [];
  if (!allowed.length || allowed.some((f) => !fieldFormats.includes(f))) return { ok: false, reason: "wrong-kind" };
  const expected = createHash("sha1").update(`public_id=${ref.publicId}&version=${ref.version}${keys.apiSecret}`).digest("hex");
  if (!safeEqual(expected, ref.signature)) return { ok: false, reason: "bad-signature" };
  return { ok: true };
}

/** Cloudinary's response signature for an upload (what verifyApplicantUpload expects). Used by tests. */
export function cloudinaryResponseSignature(publicId: string, version: number, apiSecret: string) {
  return createHash("sha1").update(`public_id=${publicId}&version=${version}${apiSecret}`).digest("hex");
}

/** A download link for a private file that stops working after `ttlS` seconds. */
export function privateDownloadUrl(
  keys: Omit<CloudinaryKeys, "folder">,
  file: { publicId: string; resourceType: string; format: string | null },
  now = Date.now(),
  ttlS = DOWNLOAD_TTL_S,
): string {
  const timestamp = Math.floor(now / 1000);
  const params: Record<string, string | number> = {
    public_id: file.publicId,
    type: "authenticated",
    timestamp,
    expires_at: timestamp + ttlS,
  };
  // Raw files keep their extension inside the public id; images (and PDFs) need the format.
  if (file.resourceType === "image" && file.format) params.format = file.format;
  const signature = signParams(params, keys.apiSecret);
  const q = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: keys.apiKey, signature });
  const type = file.resourceType === "image" ? "image" : "raw";
  return `https://api.cloudinary.com/v1_1/${keys.cloud}/${type}/download?${q.toString()}`;
}
