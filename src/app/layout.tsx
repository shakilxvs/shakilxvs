import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import { MarkSymbol } from "@/components/brand/logo";
import { THEME_SCRIPT } from "@/lib/theme/script";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

const sora = Sora({ subsets: ["latin"], variable: "--font-sora", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Other theme fonts are self-hosted and load only when a theme picks them (src/modules/site/theme-fonts.ts).
const fontVars = `${sora.variable} ${inter.variable}`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "shakilxvs", template: "%s · shakilxvs" },
  description: "shakilxvs is a product and technology studio. Founded by Shakil Ahmed.",
  applicationName: "shakilxvs",
  icons: { icon: [{ url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" }] },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF8FF" },
    { media: "(prefers-color-scheme: dark)", color: "#0F0D20" },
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
