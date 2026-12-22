import { z } from "zod";
import { PROJECT_STATES } from "@/lib/db/schema";
import { checkbox, httpUrl, imageList, imageRef, required, richText, slug, slugList, str, tags } from "@/modules/admin/form-data";
import { intentField, optionalId } from "@/modules/admin/publish";
import { withSeo } from "@/modules/admin/seo-schema";

/** Practice (service) slug picked from a select. */
export const practiceField = z
  .string()
  .trim()
  .min(1, { error: "Pick a practice." })
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: "Pick a practice." });

/** Project state select: one of PROJECT_STATES, or empty for "not stated" (null). */
export const projectStateField = z
  .union([z.enum(PROJECT_STATES), z.literal("")], { error: "Pick a state from the list." })
  .default("")
  .transform((s) => s || null);

/**
 * The "Studio build" tag's wording. Never a sample, placeholder or concept mark: the owner keeps
 * those words off public pages, and this tag is public.
 */
export const studioTagField = str(40)
  .default("")
  .refine((v) => !/\b(sample|placeholder|concept)s?\b/i.test(v), {
    error: "Use plain wording, like “Studio build” or “Own product”: the site never shows sample or concept marks.",
  });

/** Fields the project editor may set. Anything else in the form is ignored. */
export const projectSchema = withSeo(z.object({
  id: optionalId,
  intent: intentField,
  title: required("a title", 120),
  slug,
  client: str(120),
  practice: practiceField,
  industry: str(80),
  summary: str(300),
  body: richText("the overview", 40000),
  stack: tags(30),
  tags: tags(20),
  image: imageRef,
  liveUrl: httpUrl,
  role: str(200).default(""),
  challenges: richText("the challenges", 20000),
  solutions: richText("the solutions", 20000),
  gallery: imageList(24),
  repoUrl: z.string().default("").pipe(httpUrl),
  projectState: projectStateField,
  relatedServices: slugList(6),
  featured: checkbox,
  studioTag: studioTagField,
  showStudioTag: checkbox,
  needsReview: checkbox,
}));
