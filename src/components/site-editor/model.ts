import type { PageSnapshot } from "@/lib/db/schema";
import type { DraftKey } from "@/modules/site/drafts";
import type { GlobalKey } from "@/modules/site/globals";
import { PALETTE_KEYS, type Theme } from "@/modules/site/theme";

/** Everything the editor edits at once (one undo history across all of it). Pure module. */
export type Doc = {
  page: PageSnapshot;
  /** Globals in their editable shape (error pages as one-item lists). */
  site: Record<GlobalKey, Record<string, unknown>>;
  theme: Theme;
  /** Text overrides only; a missing key uses the built-in text. */
  strings: Record<string, string>;
};

/** One autosave unit: the page draft, or one site-wide area. */
export type Area = "page" | DraftKey;
export const AREAS: readonly Area[] = ["page", "nav", "footer", "contact", "announcement", "errorPages", "theme", "strings"];

export function areaValue(doc: Doc, a: Area): unknown {
  if (a === "page") return doc.page;
  if (a === "theme") return doc.theme;
  if (a === "strings") return doc.strings;
  return doc.site[a];
}

export function withArea(doc: Doc, a: Area, value: unknown): Doc {
  if (a === "page") return { ...doc, page: value as PageSnapshot };
  if (a === "theme") return { ...doc, theme: value as Theme };
  if (a === "strings") return { ...doc, strings: value as Record<string, string> };
  return { ...doc, site: { ...doc.site, [a]: value as Record<string, unknown> } };
}

export const fingerprint = (v: unknown) => JSON.stringify(v);

/** Areas whose value differs from what the server last accepted. */
export function changedAreas(doc: Doc, saved: Partial<Record<Area, string>>): Area[] {
  return AREAS.filter((a) => fingerprint(areaValue(doc, a)) !== saved[a]);
}

const HEX = /^#[0-9a-fA-F]{6}$/;
/** A theme can be saved only when every colour is a full hex value (half-typed ones wait). */
export const themeComplete = (t: Theme) => PALETTE_KEYS.every(([k]) => HEX.test(t.light[k]) && HEX.test(t.dark[k]));

/** What the editor has chosen to edit. */
export type Selection =
  | { kind: "section"; id: string }
  | { kind: "area"; key: GlobalKey }
  | { kind: "page" }
  | { kind: "theme"; group: ThemeGroup }
  | { kind: "texts"; group: string };

export type Panel = "page" | "theme" | "texts" | "site" | "testimonials";

export const THEME_GROUPS = [
  { id: "light", label: "Colours, light" },
  { id: "dark", label: "Colours, dark" },
  { id: "type", label: "Fonts and heading size" },
  { id: "shape", label: "Corners" },
] as const;
export type ThemeGroup = (typeof THEME_GROUPS)[number]["id"];

/** Where a global shows in the preview, so choosing one outlines it there. */
export const AREA_TARGET: Partial<Record<GlobalKey, string>> = {
  nav: "area:header",
  announcement: "area:announcement",
  footer: "area:footer",
};
