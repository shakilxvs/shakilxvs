import type { ImageRef } from "@/lib/db/schema";

/** One mark in the "Worked with" strip: a logo when we have one, else the name as a wordmark. */
export type ClientMark = {
  name: string;
  logo: ImageRef | null;
  /** /work/<slug>, a full https:// link, or "" (not linked). */
  href: string;
};

/** A published client testimonial, exactly as the client gave it. */
export type Testimonial = {
  id: string;
  quote: string;
  name: string;
  role: string;
  company: string;
  country: string;
  project: string;
  rating: number | null;
  verified: boolean;
  featured: boolean;
  photo: ImageRef | null;
  logo: ImageRef | null;
  /** Where the words can be checked, or "". */
  sourceUrl: string;
};
