import { z } from "zod";
import type { SeoFields } from "@/lib/db/schema";
import { checkbox, imageRef, str } from "./form-data";

/**
 * Per-entity SEO fields from the admin SeoFields card (src/components/admin/form/seo-fields.tsx).
 * Every field is optional in the form; all empty -> `seo: null` (the built-in title and description apply).
 */
export const seoShape = {
  seoTitle: str(70).default(""),
  seoDescription: str(200).default(""),
  seoImage: imageRef,
  seoNoindex: checkbox,
};

type SeoInput = { seoTitle: string; seoDescription: string; seoImage: SeoFields["image"]; seoNoindex: boolean };

export function toSeo(v: SeoInput): SeoFields | null {
  const seo: SeoFields = { title: v.seoTitle, description: v.seoDescription, image: v.seoImage ?? null, noindex: v.seoNoindex };
  return seo.title || seo.description || seo.image || seo.noindex ? seo : null;
}

/** Adds the SEO fields to an admin schema and folds them into one `seo` value. */
export function withSeo<T extends z.ZodObject>(schema: T) {
  return schema.extend(seoShape).transform((d) => {
    const { seoTitle, seoDescription, seoImage, seoNoindex, ...rest } = d as z.output<T> & SeoInput;
    return { ...(rest as z.output<T>), seo: toSeo({ seoTitle, seoDescription, seoImage, seoNoindex }) };
  });
}
