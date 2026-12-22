import type { SeoFields } from "@/lib/db/schema";
/** A seed paragraph's text may hold line breaks meaning separate paragraphs. */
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
  /** The article: rich text (document JSON) or legacy markdown. Render with <RichContent>. */
  body: string;
  /** Own search fields (admin); empty = title and excerpt. */
  seo?: SeoFields | null;
};

/** Seed posts are written as blocks; `postFromSeed` turns them into the stored body. */
export type PostSeed = Omit<Post, "body"> & { blocks: Block[] };
