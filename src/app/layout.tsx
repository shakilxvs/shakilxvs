import type { Metadata, Viewport } from "next";
import { MarkSymbol } from "@/components/brand/logo";
import { THEME_SCRIPT } from "@/lib/theme/script";
import { siteUrl } from "@/lib/site-url";
import { fontVars } from "./_fonts";
import "./globals.css";

// Fonts: src/app/_fonts (self-hosted Mona Sans and the Sora wordmark, plus the theme options).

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
