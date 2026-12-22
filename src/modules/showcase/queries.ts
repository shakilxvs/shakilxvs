import "server-only";
import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { CLIENT_MARKS } from "./content";
import { dbListClientMarks, dbListTestimonials } from "./repo";
import type { ClientMark, Testimonial } from "./types";

/** The "Worked with" strip (empty when switched off). Seed: our case-study clients. */
export function listClientMarks(): Promise<ClientMark[]> {
  return readContent({ tag: CONTENT_TAGS.showcase, key: ["marks"], db: dbListClientMarks, seed: () => CLIENT_MARKS });
}

/** Published testimonials. The seed has none: testimonials only come from real clients. */
export function listTestimonials(): Promise<Testimonial[]> {
  return readContent({ tag: CONTENT_TAGS.showcase, key: ["testimonials"], db: dbListTestimonials, seed: () => [] });
}
