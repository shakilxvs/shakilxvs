import { z } from "zod";
import { checkbox, httpUrl, imageRef, required, slug, str, tags } from "@/modules/admin/form-data";
import { intentField, optionalId } from "@/modules/admin/publish";
import { withSeo } from "@/modules/admin/seo-schema";

/** Practice (service) slug picked from a select. */
export const practiceField = z
  .string()
  .trim()
  .min(1, { error: "Pick a practice." })
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: "Pick a practice." });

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
  body: str(40000),
  stack: tags(30),
  tags: tags(20),
  image: imageRef,
  liveUrl: httpUrl,
  featured: checkbox,
  needsReview: checkbox,
}));
