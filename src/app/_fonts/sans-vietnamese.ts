import localFont from "next/font/local";

// Google's vietnamese file, unchanged. Not preloaded: a page fetches it only if it uses one of these characters.
// Same const name and descriptors as sans.ts, so this file joins the same family (see there).
const shakilxvsSans = localFont({
  src: "./sans-vietnamese.woff2",
  weight: "200 900",
  style: "normal",
  declarations: [
    { prop: "font-stretch", value: "75% 125%" },
    {
      prop: "unicode-range",
      value:
        "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB",
    },
  ],
  // Only so the root layout can apply it, which is what puts the @font-face rule on the page.
  variable: "--font-sans-vietnamese",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

export { shakilxvsSans as sansVietnamese };
