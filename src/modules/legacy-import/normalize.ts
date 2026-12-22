/**
 * Helpers that turn raw legacy Firestore documents into plain, safe values before mapping.
 * Pure: no database, no network. Used by scripts/legacy-import.ts and its tests.
 */
import type { ImageRef } from "@/lib/db/schema";

/** One Firestore document, with timestamps already turned into ISO strings. */
export type LegacyDoc = { id: string; data: Record<string, unknown> };
/** Collection name -> documents. */
export type LegacyDump = Record<string, LegacyDoc[]>;

/** Clouds used before the rename to `shakilxvs` (D-021). */
export const LEGACY_CLOUDS = ["dot2ulzin"];

/** Keys that are never imported anywhere (credentials). Matched case-insensitively on any level. */
const SECRET_KEY = /^(password|passwordplain|passwordhash|pass|pwd|secret|token|resettoken|apikey|privatekey)$/i;

/**
 * The brand is always lowercase: "ShakilXVS", "Shakilxvs" or "SHAKILXVS" -> "shakilxvs".
 * A match inside a URL path (next to a "/") is left alone: Cloudinary paths are case-sensitive.
 */
export function fixBrandCase(s: string): string {
  return s.replace(/(?<![/\w])shakilxvs(?![/\w])/gi, (m) => m.toLowerCase());
}

/** Deep copy with secret keys removed, legacy Cloudinary URLs pointed at `cloud` and the brand in lowercase. */
export function cleanValue(v: unknown, cloud: string): unknown {
  if (typeof v === "string") return fixBrandCase(rewriteCloud(v, cloud));
  if (Array.isArray(v)) return v.map((x) => cleanValue(x, cloud));
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (!SECRET_KEY.test(k)) out[k] = cleanValue(x, cloud);
    return out;
  }
  return v;
}

export function cleanDump(dump: LegacyDump, cloud: string): LegacyDump {
  const out: LegacyDump = {};
  for (const [name, docs] of Object.entries(dump)) {
    out[name] = docs.map((d) => ({ id: d.id, data: cleanValue(d.data, cloud) as Record<string, unknown> }));
  }
  return out;
}

/** `res.cloudinary.com/dot2ulzin/...` -> `res.cloudinary.com/<cloud>/...`, anywhere in a string. */
export function rewriteCloud(s: string, cloud: string): string {
  let out = s;
  for (const old of LEGACY_CLOUDS) {
    if (old === cloud) continue;
    out = out.split(`res.cloudinary.com/${old}/`).join(`res.cloudinary.com/${cloud}/`);
  }
  return out;
}

/** True when a string still names a legacy cloud. */
export function hasLegacyCloud(s: string): boolean {
  return LEGACY_CLOUDS.some((c) => s.includes(`res.cloudinary.com/${c}/`));
}

/**
 * The delivery path after `/image/upload/` for one of our Cloudinary URLs, with any leading
 * transformation segments removed (`f_auto,q_auto/v123/x.png` -> `v123/x.png`). Null for
 * anything that is not an image on `cloud`.
 */
export function cloudinaryPath(url: unknown, cloud: string): string | null {
  if (typeof url !== "string") return null;
  const prefix = `https://res.cloudinary.com/${cloud}/image/upload/`;
  if (!url.startsWith(prefix)) return null;
  const parts = url.slice(prefix.length).split("?")[0].split("/");
  while (parts.length > 1 && /^[a-z]{1,3}_[^/]*$/.test(parts[0]) && !/^v\d+$/.test(parts[0])) parts.shift();
  const path = parts.join("/");
  return path || null;
}

/** Image size lookup (Cloudinary fl_getinfo). Injected so tests and dry runs stay offline. */
export type ImageProbe = (path: string) => Promise<{ width: number; height: number } | null>;

export const FALLBACK_SIZE = { width: 1600, height: 1000 };

export async function toImageRef(url: unknown, alt: string, cloud: string, probe?: ImageProbe): Promise<ImageRef | null> {
  const path = cloudinaryPath(url, cloud);
  if (!path) return null;
  const size = (probe && (await probe(path).catch(() => null))) || FALLBACK_SIZE;
  return { path, alt: alt.slice(0, 300), width: size.width, height: size.height };
}

export const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));
export const strArr = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => str(x).trim()).filter(Boolean) : typeof v === "string" && v.trim() ? [v.trim()] : [];
export const bool = (v: unknown): boolean => v === true || v === "true";
export function iso(v: unknown): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Lowercased, punctuation-free text for matching titles and names. */
export function norm(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function slugify(s: string): string {
  return norm(s).replace(/ /g, "-").slice(0, 80).replace(/-+$/, "");
}

/** Integer minor units from a legacy amount (number or "1,200.50"). Null when not a number. */
export function toMinor(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(str(v).replace(/[^0-9.-]/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}
