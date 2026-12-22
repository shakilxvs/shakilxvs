import type { SeoFields } from "@/lib/db/schema";
import { cldStatic } from "@/lib/cloudinary-loader";

/**
 * Applies an entity's own SEO fields over its built-in metadata values. Empty fields keep
 * the fallback; an image becomes a 1200x630 Cloudinary URL.
 */
export function withEntitySeo<T extends { title: string; description: string; image?: string; noindex?: boolean }>(
  seo: SeoFields | null | undefined,
  fallback: T,
): T & { image?: string; noindex?: boolean } {
  if (!seo) return fallback;
  return {
    ...fallback,
    title: seo.title || fallback.title,
    description: seo.description || fallback.description,
    image: seo.image ? cldStatic(seo.image.path) : fallback.image,
    noindex: seo.noindex || fallback.noindex,
  };
}
