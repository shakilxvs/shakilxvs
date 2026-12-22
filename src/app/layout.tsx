import type { Metadata, Viewport } from "next";
import { Inter, Mona_Sans, Sora } from "next/font/google";
import { MarkSymbol } from "@/components/brand/logo";
import { THEME_SCRIPT } from "@/lib/theme/script";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

// Mona Sans is the site's one family; its width axis (75–125) sets display type wide and labels narrow.
const mona = Mona_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--font-mona", display: "swap" });
// Sora draws the "shakilxvs" wordmark, so the logo stays exactly as it was (and is a theme option).
const sora = Sora({ subsets: ["latin"], variable: "--font-sora", display: "swap" });
// Inter is a theme-editor option: declared, but not preloaded, so the default pages never fetch it.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });
// Other theme fonts are self-hosted and load only when a theme picks them (src/modules/site/theme-fonts.ts).
const fontVars = `${mona.variable} ${sora.variable} ${inter.variable}`;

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
