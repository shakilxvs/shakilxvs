/**
 * next/image loader for Cloudinary. Images are resized and re-encoded by Cloudinary
 * (f_auto, q_auto:eco) instead of Vercel's optimiser, so there is no per-image quota.
 *
 * A source URL may already carry a crop step, e.g. `/upload/c_fill,g_north,ar_5:4/v123/x.png`.
 * The loader appends a sizing step after it. Non-Cloudinary sources pass through unchanged.
 */
import { CLOUD_BASE, normalizeCloudUrl } from "./cloudinary-cloud";

export default function cloudinaryLoader({ src: raw, width, quality }: { src: string; width: number; quality?: number }) {
  const src = normalizeCloudUrl(raw);
  const marker = "/image/upload/";
  const at = src.indexOf(marker);
  if (!src.startsWith("https://res.cloudinary.com/") || at < 0) {
    return src.includes("?") ? `${src}&w=${width}` : `${src}?w=${width}`;
  }
  const head = src.slice(0, at + marker.length);
  const rest = src.slice(at + marker.length);
  // Insert the sizing step right before the version segment (or the public id if none).
  const v = rest.search(/(^|\/)v\d+\//);
  const before = v < 0 ? "" : rest.slice(0, v === 0 ? 0 : v + 1);
  const after = v < 0 ? rest : rest.slice(v === 0 ? 0 : v + 1);
  const step = `f_auto,q_${quality ?? "auto:eco"},w_${width},c_limit`;
  return `${head}${before}${step}/${after}`;
}

const CLOUD = CLOUD_BASE;

/** Builds a Cloudinary URL from a stored path (`v123/folder/id.ext`) and an optional crop step. */
export function cld(path: string, crop?: string) {
  return crop ? `${CLOUD}/${crop}/${path}` : `${CLOUD}/${path}`;
}

/** A fixed-size, cropped URL for places next/image does not reach (OG images, JSON-LD). */
export function cldStatic(path: string, transform = "c_fill,g_north,w_1200,h_630,f_jpg,q_auto") {
  return `${CLOUD}/${transform}/${path}`;
}
