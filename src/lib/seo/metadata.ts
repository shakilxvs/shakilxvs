import type { Metadata } from "next";
import { SITE } from "@/lib/site";

type PageMeta = {
  /** Short page title; the root layout adds " · shakilxvs". */
  title: string;
  description: string;
  /** Path from the site root, e.g. "/work/pelli". Used for the canonical URL. */
  path: string;
  /** Absolute image URL. Omit to use the route's generated opengraph-image. */
  image?: string;
  type?: "website" | "article" | "profile";
  publishedTime?: string;
  /** Keep the page out of search results (samples, placeholder steps). */
  noindex?: boolean;
};

/** Per-page metadata with canonical URL, Open Graph and Twitter card. */
export function pageMetadata({ title, description, path, image, type = "website", publishedTime, noindex }: PageMeta): Metadata {
  const images = image ? [{ url: image, width: 1200, height: 630, alt: title }] : undefined;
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
      ...(images ? { images } : {}),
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
