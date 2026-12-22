import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import localFont from "next/font/local";
import { MarkSymbol } from "@/components/brand/logo";
import { THEME_SCRIPT } from "@/lib/theme/script";
import { siteUrl } from "@/lib/site-url";
import { shakilxvsSans } from "./_fonts/sans";
import { sansLatin } from "./_fonts/sans-latin";
import { sansLatinExt } from "./_fonts/sans-latin-ext";
import { sansVietnamese } from "./_fonts/sans-vietnamese";
import "./_fonts/fallbacks.css";
import "./globals.css";

// Mona Sans is the site's one family; its width axis (75–125) sets display type wide and labels narrow.
// Self-hosted and split by unicode-range: only the core file is preloaded (src/app/_fonts/sans.ts).
// Sora draws the "shakilxvs" wordmark (font-brand in globals.css reads --font-sora), so the logo stays
// exactly as it was. Only the wordmark's letters ship, preloaded: 3 KB instead of Sora's 34 KB latin
// file (scripts/subset-fonts.py). Its fallback is next/font/google's Sora one (_fonts/fallbacks.css).
const soraWordmark = localFont({
  src: "./_fonts/sora-wordmark.woff2",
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
// Every face is applied through its variable class: that is what puts its @font-face rule on the page.
const fontVars = [shakilxvsSans, sansLatin, sansLatinExt, sansVietnamese, soraWordmark, sora, inter].map((f) => f.variable).join(" ");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "shakilxvs", template: "%s · shakilxvs" },
  description: "shakilxvs is a product and technology studio. Founded by Shakil Ahmed.",
  applicationName: "shakilxvs",
  icons: { icon: [{ url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" }] },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F4FB" },
    { media: "(prefers-color-scheme: dark)", color: "#0E0C26" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVars} suppressHydrationWarning>
      <head>
        {/* Sets data-theme before first paint. Allowed by CSP via its sha256 hash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh">
        <MarkSymbol />
        {children}
      </body>
    </html>
  );
}
