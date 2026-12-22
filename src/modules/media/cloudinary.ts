import { createHash } from "node:crypto";

/**
 * Cloudinary signed uploads without the SDK. The browser asks our admin-only endpoint for a
 * signature, uploads straight to Cloudinary, then registers the result. The API secret never
 * leaves the server.
 * https://cloudinary.com/documentation/authentication_signatures
 */

export type UploadParams = Record<string, string | number>;

/** SHA-1 of the sorted `k=v&k=v` params followed by the API secret. */
/** Formats the media library takes. Signed into each upload, so Cloudinary refuses anything else. */
export const MEDIA_FORMATS = "jpg,jpeg,png,webp,gif,avif,svg,mp4,webm,mov,mp3,m4a,wav,ogg";

export function signParams(params: UploadParams, apiSecret: string): string {
  const base = Object.keys(params)
    .filter((k) => params[k] !== "" && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(base + apiSecret).digest("hex");
}

export type ParsedAsset = { kind: "image" | "video" | "raw"; path: string; url: string };

/**
 * A pasted URL from our Cloudinary cloud -> stored path (after `/<kind>/upload/`).
 * Bare paths like `v123/folder/x.jpg` are accepted as images. Anything else is refused.
 */
export function parseCloudinaryUrl(input: string, cloud: string): ParsedAsset | null {
  const s = input.trim();
  if (/^v\d+\/[\w\-./]+\.[a-z0-9]{2,5}$/i.test(s)) {
    return { kind: "image", path: s, url: `https://res.cloudinary.com/${cloud}/image/upload/${s}` };
  }
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.hostname !== "res.cloudinary.com") return null;
  const m = u.pathname.match(/^\/([^/]+)\/(image|video|raw)\/upload\/(.+)$/);
  if (!m || m[1] !== cloud) return null;
  const rest = decodeURIComponent(m[3]);
  // Drop transformation steps before the version (or keep the public id if there is no version).
  const v = rest.search(/(^|\/)v\d+\//);
  const path = v < 0 ? rest : rest.slice(v === 0 ? 0 : v + 1);
  if (!/^[\w\-./]+$/.test(path)) return null;
  return { kind: m[2] as ParsedAsset["kind"], path, url: `https://res.cloudinary.com/${cloud}/${m[2]}/upload/${path}` };
}
