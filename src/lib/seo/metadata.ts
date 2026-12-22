import type { Metadata } from "next";
import { SITE } from "@/lib/site";

/** The site-wide share card, served at /og.png (src/app/og.png/route.ts). */
export const DEFAULT_OG = {
  url: "/og.png",
  title: "We build the software your business runs on.",
  kicker: "Product and technology studio",
  alt: "shakilxvs, a product and technology studio",
} as const;

type PageMeta = {
  /** Short page title; the root layout adds " · shakilxvs". */
  title: string;
  description: string;
  /** Path from the site root, e.g. "/work/pelli". Used for the canonical URL. */
  path: string;
  /** Absolute image URL. Omit for the route's own opengraph-image file, or the site card. */
  image?: string;
  type?: "website" | "article" | "profile";
  publishedTime?: string;
  /** Keep the page out of search results (samples, placeholder steps). */
  noindex?: boolean;
};

/** Per-page metadata with canonical URL, Open Graph and Twitter card. */
export function pageMetadata({ title, description, path, image, type = "website", publishedTime, noindex }: PageMeta): Metadata {
  // A route's own opengraph-image file still wins over this (file metadata has priority), but
  // without a default here, pages that set openGraph would ship no share image at all.
  const images = [image ? { url: image, width: 1200, height: 630, alt: title } : { url: DEFAULT_OG.url, width: 1200, height: 630, alt: DEFAULT_OG.alt }];
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName: SITE.name,
      locale: "en",
      type,
      images,
      ...(publishedTime ? { publishedTime } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      creator: SITE.handle,
      ...(image ? { images: [image] } : {}),
    },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
