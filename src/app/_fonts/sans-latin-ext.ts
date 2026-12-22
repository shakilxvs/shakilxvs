import localFont from "next/font/local";

// Google's latin-ext file, unchanged. Not preloaded: a page fetches it only if it uses one of these characters.
// Same const name and descriptors as sans.ts, so this file joins the same family (see there).
const shakilxvsSans = localFont({
  src: "./sans-latin-ext.woff2",
  weight: "200 900",
  style: "normal",
  declarations: [
    { prop: "font-stretch", value: "75% 125%" },
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
  // Only so the root layout can apply it, which is what puts the @font-face rule on the page.
  variable: "--font-sans-latin-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

export { shakilxvsSans as sansLatinExt };
