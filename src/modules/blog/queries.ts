import { contentToPlainText } from "@/lib/rich-text";
import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { POSTS } from "./content";
import { dbListPosts } from "./repo";
import type { Post } from "./types";

/** Published posts, newest first: the DB when it is the content source, else the seed. */
const newestFirst = () =>
  readContent({
    tag: CONTENT_TAGS.posts,
    key: ["list"],
    db: dbListPosts,
    seed: () => [...POSTS].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
  });

/** Read API for Insights. Async so Phase 5 can move posts to the CMS without touching pages. */
export async function listPosts(filter: { practice?: string; tag?: string } = {}): Promise<Post[]> {
  return (await newestFirst()).filter(
    (p) => (!filter.practice || p.practice === filter.practice) && (!filter.tag || p.tags.includes(filter.tag)),
  );
}

export async function listLatestPosts(limit = 3): Promise<Post[]> {
  return (await newestFirst()).slice(0, limit);
}

export async function getPost(slug: string): Promise<Post | null> {
  return (await newestFirst()).find((p) => p.slug === slug) ?? null;
}

export async function listPostSlugs(): Promise<string[]> {
  return (await newestFirst()).map((p) => p.slug);
}

/** Other posts, same topic first, for "Keep reading". */
export async function listRelatedPosts(slug: string, limit = 2): Promise<Post[]> {
  const all = await newestFirst();
  const current = all.find((p) => p.slug === slug);
  return all
    .filter((p) => p.slug !== slug)
    .sort((a, b) => Number(b.practice === current?.practice) - Number(a.practice === current?.practice))
    .slice(0, limit);
}

/** Topics (practice slugs) that have posts, with counts, for the Insights filter. */
export async function listPostTopics(): Promise<{ practice: string; count: number }[]> {
  const counts = new Map<string, number>();
  for (const p of await newestFirst()) counts.set(p.practice, (counts.get(p.practice) ?? 0) + 1);
  return [...counts].map(([practice, count]) => ({ practice, count }));
}

/** Plain text of a post, for llms.txt and search snippets. */
export function postText(post: Post): string {
  return contentToPlainText(post.body);
}
