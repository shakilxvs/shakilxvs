import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { getShowPlaceholders } from "@/modules/settings/queries";
import { LOG_POSTS } from "./content";
import { LOG_PROFILE } from "./profile";
import { dbListLogPosts } from "./repo";
import { SAMPLE_POSTS } from "./samples";
import { LOG_TYPES, type LogPost, type LogType } from "./types";

/** Every published post, samples included: the DB when it is the content source, else the seed. */
const source = () =>
  readContent({ tag: CONTENT_TAGS.log, key: ["list"], db: dbListLogPosts, seed: () => [...LOG_POSTS, ...SAMPLE_POSTS] });

async function all(includeSamples?: boolean): Promise<LogPost[]> {
  const withSamples = includeSamples ?? (await getShowPlaceholders());
  const posts = (await source()).filter((p) => withSamples || !p.sample);
  return posts.sort((a, b) => b.postedAt.localeCompare(a.postedAt));
}

/** Read API for the LogBook. Samples follow the showPlaceholders switch unless overridden. */
export async function listLogPosts(opts: { type?: LogType; includeSamples?: boolean } = {}): Promise<LogPost[]> {
  return (await all(opts.includeSamples)).filter((p) => !opts.type || p.type === opts.type);
}

export async function listLatestLogPosts(limit = 4, opts: { includeSamples?: boolean } = {}): Promise<LogPost[]> {
  return (await all(opts.includeSamples)).slice(0, limit);
}

export async function getLogPost(id: string, opts: { includeSamples?: boolean } = {}): Promise<LogPost | null> {
  return (await all(opts.includeSamples)).find((p) => p.id === id) ?? null;
}

export async function listLogPostIds(opts: { includeSamples?: boolean } = {}): Promise<string[]> {
  return (await all(opts.includeSamples)).map((p) => p.id);
}

/** The posts either side of `id` in feed order (newest first): `prev` is newer, `next` older. */
export async function getLogNeighbours(
  id: string,
  opts: { includeSamples?: boolean } = {},
): Promise<{ prev: LogPost | null; next: LogPost | null; position: number; total: number } | null> {
  const posts = await all(opts.includeSamples);
  const i = posts.findIndex((p) => p.id === id);
  if (i < 0) return null;
  return { prev: posts[i - 1] ?? null, next: posts[i + 1] ?? null, position: i + 1, total: posts.length };
}

/** Counts per type (and "all"), for the filter. */
export async function countLogPosts(opts: { includeSamples?: boolean } = {}): Promise<Record<LogType | "all", number>> {
  const posts = await all(opts.includeSamples);
  const counts = { all: posts.length } as Record<LogType | "all", number>;
  for (const t of LOG_TYPES) counts[t] = posts.filter((p) => p.type === t).length;
  return counts;
}

export async function getLogProfile() {
  const posts = await all(false);
  const since = posts.length ? new Date(posts[posts.length - 1].postedAt).getUTCFullYear() : null;
  return { ...LOG_PROFILE, postCount: posts.length, since };
}
