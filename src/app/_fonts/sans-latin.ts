import localFont from "next/font/local";

// The rest of Google's latin file (accented letters, ¡ ¿ « » ° and so on). Not preloaded: a page fetches it only if it uses one of these characters.
// Same const name and descriptors as sans.ts, so this file joins the same family (see there).
const shakilxvsSans = localFont({
  src: "./sans-latin.woff2",
  weight: "200 900",
  style: "normal",
  declarations: [
    { prop: "font-stretch", value: "75% 125%" },
    {
      prop: "unicode-range",
      value:
        "U+0000-001F, U+007F-009F, U+00A1-00A8, U+00AA-00AD, U+00AF-00B6, U+00B8-00D6, U+00D8-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-2012, U+2015-2017, U+201A-201B, U+201E-2021, U+2023-2025, U+2027-206F, U+2215, U+FEFF, U+FFFD",
    },
  ],
  // Only so the root layout can apply it, which is what puts the @font-face rule on the page.
  variable: "--font-sans-latin",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

export { shakilxvsSans as sansLatin };
