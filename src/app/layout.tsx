import type { Metadata, Viewport } from "next";
import { MarkSymbol } from "@/components/brand/logo";
import { THEME_SCRIPT } from "@/lib/theme/script";
import { siteUrl } from "@/lib/site-url";
import { fontVars } from "./_fonts";
import { getSeoDefaults } from "@/modules/settings/queries";
import "./globals.css";

// Fonts: src/app/_fonts (self-hosted Mona Sans and the Sora wordmark, plus the theme options).

/**
 * Site-wide defaults: the title (and the " · name" after every page title) and description
 * come from Admin → Settings → Search and sharing, else the studio facts.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { org, title, description } = await getSeoDefaults();
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: title, template: `%s · ${org.name}` },
    description,
    applicationName: org.name,
    icons: { icon: [{ url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" }] },
  };
}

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
