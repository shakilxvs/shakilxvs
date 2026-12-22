import { z } from "zod";
import { imageRef, int, isoDate, required, richText, slug, str, tags } from "@/modules/admin/form-data";
import { intentField, optionalId } from "@/modules/admin/publish";
import { withSeo } from "@/modules/admin/seo-schema";
import { practiceField } from "@/modules/projects/admin-schema";

/** Fields the insight editor may set. Anything else in the form is ignored. */
export const postSchema = withSeo(z.object({
  id: optionalId,
  intent: intentField,
  title: required("a title", 140),
  slug,
  excerpt: str(300),
  practice: practiceField,
  tags: tags(12),
  body: richText("the body", 60000),
  cover: imageRef,
  author: z
    .string()
    .trim()
    .max(40)
    .refine((s) => s === "" || /^[a-z0-9]+([-_.][a-z0-9]+)*$/.test(s), { error: "Use a team handle, like shakil." })
    .transform((s) => s || "shakil"),
  readMinutes: int(0, 120).default(0),
  publishedOn: isoDate,
  revisedOn: isoDate,
}));
