import { z } from "zod";
import { THEME_FONT_FACES } from "./theme-fonts";

/**
 * Theme editor model (Phase 5c). Defaults mirror src/app/globals.css exactly, and themeCss()
 * emits only what differs from them, so an untouched theme adds nothing to the page.
 * The output is a few CSS custom properties in a <style> tag: no runtime JS.
 */

export const PALETTE_KEYS = [
  ["bg", "--bg", "Page background"],
  ["bg2", "--bg2", "Alternate background"],
  ["surface", "--surface", "Cards and panels"],
  ["ink", "--ink", "Text"],
  ["ink2", "--ink2", "Secondary text"],
  ["ink3", "--ink3", "Muted text"],
  ["line", "--line", "Lines and borders"],
  ["accent", "--accent", "Accent (links, buttons)"],
  ["accentInk", "--accent-ink", "Text on accent"],
  ["accentSoft", "--accent-soft", "Soft accent (hover, tags)"],
  ["deep", "--deep", "Dark band (footer, CTA)"],
  ["onDeep", "--on-deep", "Text on the dark band"],
  ["onDeep2", "--on-deep2", "Secondary text on the dark band"],
  ["lilac", "--lilac", "Highlight on the dark band"],
] as const;

export type PaletteKey = (typeof PALETTE_KEYS)[number][0];
export type Palette = Record<PaletteKey, string>;

/**
 * Curated families. Mona Sans, Sora and Inter are the site's own next/font families (root layout); the rest
 * are self-hosted files under /fonts/theme whose @font-face rules ship only when a theme uses
 * them (theme-fonts.ts), so the default pages carry no extra CSS.
 */
export const FONT_OPTIONS = [
  { value: "mona-sans", label: "Mona Sans", family: "var(--font-mona)" },
  { value: "sora", label: "Sora", family: "var(--font-sora-text)" },
  { value: "inter", label: "Inter", family: "var(--font-inter)" },
  { value: "manrope", label: "Manrope", family: `"Manrope","Manrope Fallback"` },
  { value: "dm-sans", label: "DM Sans", family: `"DM Sans","DM Sans Fallback"` },
  { value: "space-grotesk", label: "Space Grotesk", family: `"Space Grotesk","Space Grotesk Fallback"` },
  { value: "plus-jakarta", label: "Plus Jakarta Sans", family: `"Plus Jakarta Sans","Plus Jakarta Sans Fallback"` },
  { value: "outfit", label: "Outfit", family: `"Outfit","Outfit Fallback"` },
  { value: "fraunces", label: "Fraunces (serif)", family: `"Fraunces","Fraunces Fallback"` },
] as const;

export type FontKey = (typeof FONT_OPTIONS)[number]["value"];

export type Theme = {
  light: Palette;
  dark: Palette;
  /** Corner radii in px: small, medium, large, extra large. */
  radius: { r1: number; r2: number; r3: number; r4: number };
  fonts: { display: FontKey; body: FontKey };
  /** Multiplies the heading sizes (1 = as designed). */
  typeScale: number;
};

export const DEFAULT_THEME: Theme = {
  light: {
    bg: "#f5f4fb",
    bg2: "#ece9fa",
    surface: "#ffffff",
    ink: "#17133d",
    ink2: "#55507a",
    ink3: "#5f5a84",
    line: "#d9d5ee",
    accent: "#4f3fd8",
    accentInk: "#ffffff",
    accentSoft: "#e7e3ff",
    deep: "#17133d",
    onDeep: "#efedff",
    onDeep2: "#c3bee6",
    lilac: "#c9c1ff",
  },
  dark: {
    bg: "#0e0c26",
    bg2: "#15123a",
    surface: "#1a1640",
    ink: "#efedff",
    ink2: "#aba6d3",
    ink3: "#a29dcb",
    line: "#352f6c",
    accent: "#9d90f2",
    accentInk: "#17133d",
    accentSoft: "#272163",
    deep: "#08061a",
    onDeep: "#efedff",
    onDeep2: "#c3bee6",
    lilac: "#b4a9f8",
  },
  radius: { r1: 10, r2: 16, r3: 20, r4: 28 },
  fonts: { display: "mona-sans", body: "mona-sans" },
  typeScale: 1,
};

/**
 * The defaults before the December 2026 redesign. The theme editor saves every value, so a theme
 * saved back then holds these even where nobody changed them. resolveTheme() reads a stored value
 * equal to its old default as "not set", so those rows pick up the new look instead of pinning the old one.
 */
const LEGACY_DEFAULTS: Theme = {
  light: {
    bg: "#faf8ff",
    bg2: "#f1eefb",
    surface: "#ffffff",
    ink: "#14112b",
    ink2: "#4a4566",
    ink3: "#625c7e",
    line: "#ddd8ee",
    accent: "#5b4bc8",
    accentInk: "#ffffff",
    accentSoft: "#ece8ff",
    deep: "#14112b",
    onDeep: "#f5f3ff",
    onDeep2: "#c9c3e6",
    lilac: "#9d90f2",
  },
  dark: {
    bg: "#0f0d20",
    bg2: "#17142e",
    surface: "#1c1838",
    ink: "#f3f1ff",
    ink2: "#c4bfdd",
    ink3: "#a49ec2",
    line: "#2e2950",
    accent: "#9d90f2",
    accentInk: "#14112b",
    accentSoft: "#25204a",
    deep: "#07061a",
    onDeep: "#f5f3ff",
    onDeep2: "#c9c3e6",
    lilac: "#9d90f2",
  },
  radius: { r1: 12, r2: 20, r3: 28, r4: 40 },
  fonts: { display: "sora", body: "inter" },
  typeScale: 1,
};

/** Drops the entries of a stored group that still hold their legacy default. */
function changedOnly<T extends Record<string, unknown>>(stored: unknown, legacy: T): Partial<T> {
  if (!stored || typeof stored !== "object") return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(stored)) {
    const was = legacy[k];
    const same = typeof v === "string" && typeof was === "string" ? v.toLowerCase() === was.toLowerCase() : v === was;
    if (!same) out[k] = v;
  }
  return out as Partial<T>;
}

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, { error: "Use a 6-digit hex colour." }).transform((v) => v.toLowerCase());
const palette = z.object(Object.fromEntries(PALETTE_KEYS.map(([k]) => [k, hex])) as Record<PaletteKey, typeof hex>);
const px = z.number().int().min(0).max(64);
const font = z.enum(FONT_OPTIONS.map((f) => f.value) as [FontKey, ...FontKey[]]);

export const themeSchema = z.object({
  light: palette,
  dark: palette,
  radius: z.object({ r1: px, r2: px, r3: px, r4: px }),
  fonts: z.object({ display: font, body: font }),
  typeScale: z.number().min(0.8).max(1.25),
});

/** A stored theme merged over the defaults (older rows may miss newer keys). Invalid = defaults. */
export function resolveTheme(stored: unknown): Theme {
  if (!stored || typeof stored !== "object") return DEFAULT_THEME;
  const s = stored as Partial<Theme>;
  const L = LEGACY_DEFAULTS;
  const merged = {
    light: { ...DEFAULT_THEME.light, ...changedOnly(s.light, L.light) },
    dark: { ...DEFAULT_THEME.dark, ...changedOnly(s.dark, L.dark) },
    radius: { ...DEFAULT_THEME.radius, ...changedOnly(s.radius, L.radius) },
    fonts: { ...DEFAULT_THEME.fonts, ...changedOnly(s.fonts, L.fonts) },
    typeScale: s.typeScale ?? DEFAULT_THEME.typeScale,
  };
  const r = themeSchema.safeParse(merged);
  return r.success ? (r.data as Theme) : DEFAULT_THEME;
}

/** The CSS font-family value for a curated font. */
export const fontFamily = (k: FontKey): string => FONT_OPTIONS.find((f) => f.value === k)?.family ?? "var(--font-mona)";

function paletteDecls(p: Palette, base: Palette): string[] {
  return PALETTE_KEYS.filter(([k]) => p[k] !== base[k]).map(([k, v]) => `${v}:${p[k]}`);
}

/**
 * CSS for the theme, only the values that differ from globals.css. Empty when nothing changed.
 * `html:root` outranks the defaults; the dark block also covers the no-JS OS-dark fallback.
 */
export function themeCss(t: Theme): string {
  const d = DEFAULT_THEME;
  const root = [
    ...paletteDecls(t.light, d.light),
    ...(["r1", "r2", "r3", "r4"] as const).filter((k) => t.radius[k] !== d.radius[k]).map((k) => `--${k}:${t.radius[k]}px`),
    ...(t.fonts.display !== d.fonts.display ? [`--f-display:${fontFamily(t.fonts.display)}`] : []),
    ...(t.fonts.body !== d.fonts.body ? [`--f-body:${fontFamily(t.fonts.body)}`] : []),
    ...(t.typeScale !== d.typeScale ? [`--type-scale:${t.typeScale}`] : []),
  ];
  // Dark inherits nothing from the light overrides for colours: compare against the dark defaults.
  const dark = paletteDecls(t.dark, d.dark);
  // Only the chosen families' @font-face rules (constant data, not user input).
  const faces = [...new Set([t.fonts.display, t.fonts.body])].map((k) => THEME_FONT_FACES[k] ?? "");
  const out: string[] = faces.filter(Boolean);
  if (root.length) out.push(`html:root{${root.join(";")}}`);
  if (dark.length) {
    out.push(`html:root[data-theme="dark"]{${dark.join(";")}}`);
    out.push(`@media (prefers-color-scheme:dark){html:root:not([data-theme]){${dark.join(";")}}}`);
  }
  return out.join("");
}

// ---------------------------------------------------------------- WCAG contrast

function luminance(hexColor: string): number {
  const n = parseInt(hexColor.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** WCAG 2.x contrast ratio between two hex colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Text/background pairs the site uses, with the WCAG AA minimum for normal text. */
const PAIRS: { fg: PaletteKey; bg: PaletteKey; label: string; min: number }[] = [
  { fg: "ink", bg: "bg", label: "Text on the page", min: 4.5 },
  { fg: "ink", bg: "bg2", label: "Text on the alternate background", min: 4.5 },
  { fg: "ink", bg: "surface", label: "Text on cards", min: 4.5 },
  { fg: "ink2", bg: "bg", label: "Secondary text on the page", min: 4.5 },
  { fg: "ink2", bg: "surface", label: "Secondary text on cards", min: 4.5 },
  { fg: "ink3", bg: "bg", label: "Muted text on the page", min: 4.5 },
  { fg: "accent", bg: "bg", label: "Links on the page", min: 4.5 },
  { fg: "accentInk", bg: "accent", label: "Button text", min: 4.5 },
  { fg: "ink", bg: "accentSoft", label: "Text on soft accent", min: 4.5 },
  { fg: "onDeep", bg: "deep", label: "Text on the dark band", min: 4.5 },
  { fg: "onDeep2", bg: "deep", label: "Secondary text on the dark band", min: 4.5 },
];

export type ContrastIssue = { mode: "light" | "dark"; label: string; fg: PaletteKey; bg: PaletteKey; ratio: number; min: number };

/** Every pair below WCAG AA (4.5:1 for normal text). */
export function contrastIssues(t: Theme): ContrastIssue[] {
  const issues: ContrastIssue[] = [];
  for (const mode of ["light", "dark"] as const) {
    const p = t[mode];
    for (const pair of PAIRS) {
      const ratio = contrastRatio(p[pair.fg], p[pair.bg]);
      if (ratio < pair.min) issues.push({ mode, label: pair.label, fg: pair.fg, bg: pair.bg, ratio: Math.round(ratio * 100) / 100, min: pair.min });
    }
  }
  return issues;
}

/**
 * Every theme variable (not just the changes), for the editor's instant preview: it is laid over
 * whatever the page was rendered with, so changing a colour back to its default must win too.
 */
export function themeCssFull(t: Theme): string {
  const vars = (p: Palette) => PALETTE_KEYS.map(([k, v]) => `${v}:${p[k]}`);
  const root = [
    ...vars(t.light),
    ...(["r1", "r2", "r3", "r4"] as const).map((k) => `--${k}:${t.radius[k]}px`),
    `--f-display:${fontFamily(t.fonts.display)}`,
    `--f-body:${fontFamily(t.fonts.body)}`,
    `--type-scale:${t.typeScale}`,
  ];
  const dark = vars(t.dark).join(";");
  const faces = [...new Set([t.fonts.display, t.fonts.body])].map((k) => THEME_FONT_FACES[k] ?? "").filter(Boolean);
  return [
    ...faces,
    `html:root:root{${root.join(";")}}`,
    `html:root:root[data-theme="dark"]{${dark}}`,
    `@media (prefers-color-scheme:dark){html:root:root:not([data-theme]){${dark}}}`,
  ].join("");
}
