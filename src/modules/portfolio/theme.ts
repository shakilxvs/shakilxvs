import type { PortfolioTheme } from "./data";

/**
 * Portfolio themes. Each preset is one of the studio pastels used as the name panel; the page
 * around it is derived from that colour, in a light and a dark version. Custom panel and accent
 * colours replace the preset's. Text on any colour is picked by contrast, never set by hand.
 */

const INK = "#14112B";
const PAPER = "#FFFFFF";
const NIGHT = "#0F0D20";
const MOON = "#F4F1FF";
const MUTED = "#57506F";

export const PRESET_INFO: Record<PortfolioTheme["preset"], { label: string; panel: string; dark?: boolean }> = {
  lilac: { label: "Lilac", panel: "#E0B0FF" },
  peach: { label: "Peach", panel: "#F7D9BC" },
  sage: { label: "Sage", panel: "#A8C3BC" },
  mint: { label: "Mint", panel: "#ADEBB3" },
  butter: { label: "Butter", panel: "#FFFFC5" },
  rose: { label: "Rose", panel: "#FFB5C0" },
  night: { label: "Night", panel: "#2B2452", dark: true },
};

export const FONT_LABELS: Record<PortfolioTheme["font"], { label: string; family: string }> = {
  sora: { label: "Sora", family: "var(--font-sora-text)" },
  inter: { label: "Inter", family: "var(--font-inter)" },
  manrope: { label: "Manrope", family: `"Manrope","Manrope Fallback"` },
  "dm-sans": { label: "DM Sans", family: `"DM Sans","DM Sans Fallback"` },
  "space-grotesk": { label: "Space Grotesk", family: `"Space Grotesk","Space Grotesk Fallback"` },
  "plus-jakarta": { label: "Plus Jakarta", family: `"Plus Jakarta Sans","Plus Jakarta Sans Fallback"` },
  outfit: { label: "Outfit", family: `"Outfit","Outfit Fallback"` },
  fraunces: { label: "Fraunces", family: `"Fraunces","Fraunces Fallback"` },
};

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: number[]): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** `t` of b over a (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours (1 to 21). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

/** Ink or white, whichever reads better on `bg`. */
export function inkOn(bg: string): string {
  return contrast(bg, INK) >= contrast(bg, PAPER) ? INK : PAPER;
}

/**
 * A custom light background, lightened just enough that body and muted text stay readable
 * (4.5:1 for the muted grey). Light colours come back unchanged.
 */
export function readableLightBg(bg: string): string {
  for (let t = 0; t <= 1; t += 0.05) {
    const c = mix(bg, PAPER, t);
    if (contrast(MUTED, c) >= 4.5) return c;
  }
  return PAPER;
}

export type Palette = { bg: string; surface: string; text: string; muted: string; line: string; panel: string; panelInk: string; accent: string; accentInk: string };

export type ResolvedTheme = { light: Palette; dark: Palette; scheme: "auto" | "light" | "dark"; font: string; shape: PortfolioTheme["shape"]; fill: PortfolioTheme["fill"] };

export function resolveTheme(t: PortfolioTheme): ResolvedTheme {
  const info = PRESET_INFO[t.preset];
  const panel = t.panel ?? info.panel;
  const panelInk = inkOn(panel);

  const lightAccent = t.accent ?? (info.dark ? "#E0B0FF" : INK);
  const darkAccent = t.accent ?? (info.dark ? "#E0B0FF" : panel);
  const light: Palette = {
    bg: t.background ? readableLightBg(t.background) : mix(PAPER, panel, 0.16),
    surface: PAPER,
    text: INK,
    muted: MUTED,
    line: mix(PAPER, INK, 0.1),
    panel,
    panelInk,
    accent: lightAccent,
    accentInk: inkOn(lightAccent),
  };
  const dark: Palette = {
    bg: mix(NIGHT, t.background ?? panel, t.background ? 0.08 : 0.05),
    surface: mix(NIGHT, panel, 0.11),
    text: MOON,
    muted: "#ABA4CB",
    line: mix(NIGHT, MOON, 0.12),
    panel,
    panelInk,
    accent: darkAccent,
    accentInk: inkOn(darkAccent),
  };
  return {
    light,
    dark,
    scheme: info.dark ? "dark" : t.mode,
    font: FONT_LABELS[t.font].family,
    shape: t.shape,
    fill: t.fill,
  };
}

/** CSS custom properties for the portfolio root: `--l-*` and `--d-*`, picked by the stylesheet. */
export function themeVars(r: ResolvedTheme): Record<string, string> {
  const out: Record<string, string> = { "--pf-font": r.font };
  for (const [k, v] of Object.entries(r.light)) out[`--l-${k}`] = v;
  for (const [k, v] of Object.entries(r.dark)) out[`--d-${k}`] = v;
  return out;
}

/** Contrast warnings the editor shows next to custom colours. */
export function themeWarnings(t: PortfolioTheme): string[] {
  const r = resolveTheme(t);
  const out: string[] = [];
  if (t.background && r.scheme !== "dark" && readableLightBg(t.background) !== t.background) {
    out.push("Your page background was lightened so text stays readable.");
  }
  if (t.accent && contrast(r.light.accent, r.light.bg) < 3 && r.scheme !== "dark") out.push("Your accent is hard to see on the light background.");
  if (t.accent && contrast(r.dark.accent, r.dark.bg) < 3 && r.scheme !== "light") out.push("Your accent is hard to see on the dark background.");
  return out;
}
