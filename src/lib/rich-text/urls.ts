import { CLOUD_BASE, normalizeCloudUrl } from "../cloudinary-cloud";
import { safeHref } from "../markdown";
import { RICH_LIMITS } from "./schema";

/**
 * A link target the rich text may keep: https/http, mailto, or a same-site path (through the
 * shared `safeHref`). Whitespace, control characters and backslashes are refused outright,
 * since browsers read `/\host` as another origin.
 */
export function richHref(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const href = input.trim();
  if (!href || href.length > RICH_LIMITS.maxHref) return null;
  if (/[\s\\\u0000-\u001f\u007f]/.test(href)) return null;
  return safeHref(href);
}

/**
 * What the link box turns typed text into: a bare domain gets https://, an address gets
 * mailto:. Returns null when the result is still not a safe link.
 */
export function linkFromInput(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith("/")) return richHref(s);
  if (/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(s)) return richHref(`mailto:${s}`);
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(s)) return richHref(`https://${s}`);
  return richHref(s);
}

/**
 * An image the rich text may show: only this site's Cloudinary account (the media library).
 * Accepts a full delivery URL (transformations are dropped) or a stored path such as
 * `v123/folder/x.jpg`, and returns the canonical `https://res.cloudinary.com/<cloud>/image/upload/<path>`.
 */
export function richImageSrc(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const s = normalizeCloudUrl(input.trim());
  if (!s || s.length > 1000) return null;
  let path: string;
  if (/^v\d+\//.test(s)) {
    path = s;
  } else {
    const prefix = `${CLOUD_BASE}/`;
    if (!s.startsWith(prefix)) return null;
    let rest: string;
    try {
      rest = decodeURIComponent(s.slice(prefix.length));
    } catch {
      return null;
    }
    // Drop transformation steps before the version (or keep the public id if there is none).
    const v = rest.search(/(^|\/)v\d+\//);
    path = v < 0 ? rest : rest.slice(v === 0 ? 0 : v + 1);
  }
  if (!/^[\w\-./]+$/.test(path) || path.includes("..") || path.startsWith("/") || path.includes("//")) return null;
  return `${CLOUD_BASE}/${path}`;
}
