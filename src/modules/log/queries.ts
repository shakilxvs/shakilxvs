import { showPlaceholders } from "@/lib/flags";
import { LOG_POSTS } from "./content";
import { LOG_PROFILE } from "./profile";
import { SAMPLE_POSTS } from "./samples";
import { LOG_TYPES, type LogPost, type LogType } from "./types";

function all(includeSamples = showPlaceholders): LogPost[] {
  const posts = includeSamples ? [...LOG_POSTS, ...SAMPLE_POSTS] : [...LOG_POSTS];
  return posts.sort((a, b) => b.postedAt.localeCompare(a.postedAt));
}

/** Read API for the LogBook. Async so Phase 5 can switch to the DB without touching pages. */
export async function listLogPosts(opts: { type?: LogType; includeSamples?: boolean } = {}): Promise<LogPost[]> {
  return all(opts.includeSamples).filter((p) => !opts.type || p.type === opts.type);
}

export async function listLatestLogPosts(limit = 4, opts: { includeSamples?: boolean } = {}): Promise<LogPost[]> {
  return all(opts.includeSamples).slice(0, limit);
}

export async function getLogPost(id: string, opts: { includeSamples?: boolean } = {}): Promise<LogPost | null> {
  return all(opts.includeSamples).find((p) => p.id === id) ?? null;
}

export async function listLogPostIds(opts: { includeSamples?: boolean } = {}): Promise<string[]> {
  return all(opts.includeSamples).map((p) => p.id);
}

/** The posts either side of `id` in feed order (newest first): `prev` is newer, `next` older. */
export async function getLogNeighbours(
  id: string,
  opts: { includeSamples?: boolean } = {},
): Promise<{ prev: LogPost | null; next: LogPost | null; position: number; total: number } | null> {
  const posts = all(opts.includeSamples);
  const i = posts.findIndex((p) => p.id === id);
  if (i < 0) return null;
  return { prev: posts[i - 1] ?? null, next: posts[i + 1] ?? null, position: i + 1, total: posts.length };
}

/** Counts per type (and "all"), for the filter. */
export async function countLogPosts(opts: { includeSamples?: boolean } = {}): Promise<Record<LogType | "all", number>> {
  const posts = all(opts.includeSamples);
  const counts = { all: posts.length } as Record<LogType | "all", number>;
  for (const t of LOG_TYPES) counts[t] = posts.filter((p) => p.type === t).length;
  return counts;
}

export async function getLogProfile() {
  const posts = all(false);
  const since = posts.length ? new Date(posts[posts.length - 1].postedAt).getUTCFullYear() : null;
  return { ...LOG_PROFILE, postCount: posts.length, since };
}
