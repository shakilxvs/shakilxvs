import localFont from "next/font/local";

/*
 * Mona Sans, self-hosted and split by unicode-range so a page preloads only the characters it sets.
 * scripts/subset-fonts.py makes the files from Google Fonts' own (same outlines, axes and kerning) and
 * prints the ranges declared here and in sans-latin.ts, sans-latin-ext.ts and sans-vietnamese.ts.
 *
 * One family, four files: Turbopack names a next/font/local family after the const it is assigned to, so
 * each file is declared in its own module under the same name, `shakilxvsSans`, with identical weight,
 * style and stretch descriptors. The browser then treats the four faces as one family and picks a file
 * per character. (The name: the OFL reserves "Mona" for the original files, and these are subsets.)
 *
 * The fallback keeps next/font/google's metric-matched Arial for Mona Sans (fallbacks.css).
 */
export const shakilxvsSans = localFont({
  src: "./sans-core.woff2",
  weight: "200 900",
  style: "normal",
  declarations: [
    { prop: "font-stretch", value: "75% 125%" },
    {
      prop: "unicode-range",
      value:
        "U+0020-007E, U+00A0, U+00A9, U+00AE, U+00B7, U+00D7, U+2013-2014, U+2018-2019, U+201C-201D, U+2022, U+2026, U+20AC, U+2122, U+2191, U+2193, U+2212",
    },
  ],
  variable: "--font-mona",
  display: "swap",
  preload: true,
  adjustFontFallback: false,
  fallback: ["shakilxvsSans Fallback"],
});
