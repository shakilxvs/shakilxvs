import { Inter, Sora } from "next/font/google";
import localFont from "next/font/local";
import { shakilxvsSans } from "./sans";
import { sansLatin } from "./sans-latin";
import { sansLatinExt } from "./sans-latin-ext";
import { sansVietnamese } from "./sans-vietnamese";
import "./fallbacks.css";

/*
 * Every font the root layout sets, in one module. app/global-error.tsx imports it as well, so the font
 * CSS is always loaded together with globals.css and Turbopack's CSS chunking keeps both in one file:
 * one render-blocking request, not two.
 */

// Mona Sans is the site's one family; its width axis (75–125) sets display type wide and labels narrow.
// Self-hosted and split by unicode-range: only the core file is preloaded (sans.ts).
// Sora draws the "shakilxvs" wordmark (font-brand in globals.css reads --font-sora), so the logo stays
// exactly as it was. Only the wordmark's letters ship, preloaded: 3 KB instead of Sora's 34 KB latin
// file (scripts/subset-fonts.py). Its fallback is next/font/google's Sora one (fallbacks.css).
const soraWordmark = localFont({
  src: "./sora-wordmark.woff2",
  weight: "100 800",
  style: "normal",
  declarations: [{ prop: "unicode-range", value: "U+0061, U+0068-0069, U+006B-006C, U+0073, U+0076, U+0078" }],
  variable: "--font-sora",
  display: "swap",
  preload: true,
  adjustFontFallback: false,
  fallback: ["soraWordmark Fallback"],
});
// The whole Sora is a theme and portfolio option (src/modules/site/theme.ts, src/modules/portfolio/theme.ts):
// declared, but not preloaded, so the default pages never fetch it.
const sora = Sora({ subsets: ["latin"], variable: "--font-sora-text", display: "swap", preload: false });
// Inter is a theme-editor option: declared, but not preloaded, so the default pages never fetch it.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });
// Other theme fonts are self-hosted and load only when a theme picks them (src/modules/site/theme-fonts.ts).

/** The variable classes for <html>. Every face is applied through one: that puts its @font-face on the page. */
export const fontVars = [shakilxvsSans, sansLatin, sansLatinExt, sansVietnamese, soraWordmark, sora, inter]
  .map((f) => f.variable)
  .join(" ");
