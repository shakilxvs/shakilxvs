import type { SeoFields } from "@/lib/db/schema";
export type ProjectImage = {
  /** Cloudinary path after `/image/upload/`, e.g. `v123/portfolio/media/x.png`. */
  path: string;
  alt: string;
  width: number;
  height: number;
};

export type Project = {
  slug: string;
  title: string;
  client: string;
  /** Practice slug (services module). */
  practice: string;
  industry: string;
  /** One line for cards and the meta description. */
  summary: string;
  /** Case-study overview paragraphs. May be empty. */
  body: string[];
  stack: string[];
  tags: string[];
  /** Full-page screenshot of the live site. */
  image: ProjectImage;
  liveUrl: string | null;
  featured: boolean;
  order: number;
  /** Copy written for the rebuild and not yet approved by the owner. */
  draft?: boolean;
  /** Own search fields (admin); empty = title and summary. */
  seo?: SeoFields | null;
};
