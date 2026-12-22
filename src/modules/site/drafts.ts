import { z } from "zod";
import { GLOBAL_KEYS, parseGlobal, type GlobalKey } from "./globals";
import { isStringKey, STRING_DEFS, stringValueOk } from "./strings";
import { themeSchema, type Theme } from "./theme";

/**
 * Site-wide drafts for the visual editor (pure; admin, preview and tests).
 * Each area is stored whole in `site_drafts` under its key, in the same shape the live column
 * holds, so publishing is a plain copy and the preview reads it with the same resolvers.
 */

export const DRAFT_KEYS = [...GLOBAL_KEYS, "theme", "strings"] as const;
export type DraftKey = GlobalKey | "theme" | "strings";
export type SiteDrafts = Partial<Record<DraftKey, unknown>>;

export const isDraftKey = (k: unknown): k is DraftKey => typeof k === "string" && (DRAFT_KEYS as readonly string[]).includes(k);

/** Area names as the owner sees them (publish summary, history). */
export const DRAFT_LABELS: Record<DraftKey, string> = {
  nav: "Header menu",
  footer: "Footer",
  contact: "Contact details",
  announcement: "Announcement bar",
  errorPages: "Error pages",
  theme: "Theme",
  strings: "Texts",
};

const stringsSchema = z.record(z.string(), z.string().max(600, { error: "Keep each text under 600 characters." }));

export type DraftParse =
  | { ok: true; value: unknown }
  | { ok: false; errors: { path: string; message: string }[] };

/**
 * Validates an edited area and returns the value to store (live shape).
 * - globals: the editor's (editable) shape, checked by the same rules as the old Site screen
 * - theme: the full theme
 * - strings: overrides only; empty or default text is dropped (= use the built-in text)
 */
export function parseDraft(key: DraftKey, input: unknown): DraftParse {
  if (key === "theme") {
    const r = themeSchema.safeParse(input);
    return r.success ? { ok: true, value: r.data as Theme } : { ok: false, errors: r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) };
  }
  if (key === "strings") {
    const r = stringsSchema.safeParse(input);
    if (!r.success) return { ok: false, errors: r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) };
    const unknown = Object.keys(r.data).find((k) => !isStringKey(k));
    if (unknown) return { ok: false, errors: [{ path: unknown, message: `Unknown text: ${unknown}` }] };
    return { ok: true, value: cleanStrings(r.data) };
  }
  const r = parseGlobal(key, input);
  return r.ok ? { ok: true, value: r.value } : { ok: false, errors: r.errors };
}

/** Overrides worth storing: trimmed, non-empty and different from the built-in text. */
export function cleanStrings(input: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    if (!isStringKey(k)) continue;
    const t = v.trim();
    if (t && t !== STRING_DEFS[k].default && stringValueOk(k, t)) out[k] = t;
  }
  return out;
}

/**
 * What the preview reads for an area: the draft when there is one, else the live value.
 * Strings drafts are the whole override map (a cleared text is absent), never a patch.
 */
export function overlay<T>(live: T, drafts: SiteDrafts, key: DraftKey): T {
  return key in drafts && drafts[key] !== undefined ? (drafts[key] as T) : live;
}

/** Live stored globals + theme with any drafts laid over them (what the preview resolves). */
export function withDrafts<T extends Record<GlobalKey | "theme", unknown>>(live: T, drafts: SiteDrafts): T {
  const out = { ...live };
  for (const k of [...GLOBAL_KEYS, "theme"] as const) (out as Record<string, unknown>)[k] = overlay(live[k], drafts, k);
  return out;
}
