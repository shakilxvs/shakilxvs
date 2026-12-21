import { POSTS } from "./content";
import type { Post } from "./types";

const newestFirst = () => [...POSTS].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

/** Read API for Insights. Async so Phase 5 can move posts to the CMS without touching pages. */
export async function listPosts(filter: { practice?: string; tag?: string } = {}): Promise<Post[]> {
  return newestFirst().filter(
    (p) => (!filter.practice || p.practice === filter.practice) && (!filter.tag || p.tags.includes(filter.tag)),
  );
}

export async function listLatestPosts(limit = 3): Promise<Post[]> {
  return newestFirst().slice(0, limit);
}

export async function getPost(slug: string): Promise<Post | null> {
  return POSTS.find((p) => p.slug === slug) ?? null;
}

export async function listPostSlugs(): Promise<string[]> {
  return newestFirst().map((p) => p.slug);
}

/** Other posts, same topic first, for "Keep reading". */
export async function listRelatedPosts(slug: string, limit = 2): Promise<Post[]> {
  const current = POSTS.find((p) => p.slug === slug);
  return newestFirst()
    .filter((p) => p.slug !== slug)
    .sort((a, b) => Number(b.practice === current?.practice) - Number(a.practice === current?.practice))
    .slice(0, limit);
}

/** Topics (practice slugs) that have posts, with counts, for the Insights filter. */
export async function listPostTopics(): Promise<{ practice: string; count: number }[]> {
  const counts = new Map<string, number>();
  for (const p of newestFirst()) counts.set(p.practice, (counts.get(p.practice) ?? 0) + 1);
  return [...counts].map(([practice, count]) => ({ practice, count }));
}

/** Plain text of a post, for llms.txt and search snippets. */
export function postText(post: Post): string {
  return post.blocks.map((b) => ("text" in b ? b.text : b.items.join(" "))).join("\n\n");
}
