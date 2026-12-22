import type { SeoFields } from "@/lib/db/schema";
export type Block =
  | { type: "p" | "h2" | "h3" | "blockquote"; text: string }
  | { type: "ul" | "ol"; items: string[] };

export type Post = {
  slug: string;
  title: string;
  /** One or two lines for cards and the meta description. */
  excerpt: string;
  /** Practice slug used as the topic. */
  practice: string;
  tags: string[];
  /** ISO date (yyyy-mm-dd). */
  publishedAt: string;
  updatedAt?: string;
  readMinutes: number;
  /** Cloudinary path after `/image/upload/`. Empty alt = decorative (title sits beside it). */
  cover: { path: string; alt: string; width: number; height: number } | null;
  /** Team handle of the author. */
  author: string;
  blocks: Block[];
  /** Own search fields (admin); empty = title and excerpt. */
  seo?: SeoFields | null;
};
