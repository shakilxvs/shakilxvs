import { z } from "zod";
import { faqPairs, imageRef, int, lines, pairs, required, slug, slugList, str } from "@/modules/admin/form-data";
import { intentField, optionalId } from "@/modules/admin/publish";
import { withSeo } from "@/modules/admin/seo-schema";

/** Fields the service editor may set. Anything else in the form is ignored. */
export const serviceSchema = withSeo(z.object({
  id: optionalId,
  intent: intentField,
  name: required("a name", 80),
  slug,
  pastel: int(1, 6).default(1),
  short: str(140),
  headline: str(120),
  lead: str(300),
  includes: pairs(12),
  deliverables: lines(20, 120),
  tools: lines(20, 60),
  serviceTypes: lines(12, 80),
  category: str(60).default(""),
  image: imageRef,
  faqs: faqPairs(12, 1000),
  relatedProjects: slugList(12),
}));
