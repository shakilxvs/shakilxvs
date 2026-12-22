import "server-only";
import { unstable_cache } from "next/cache";
import { getDb, type Db } from "@/lib/db";

/**
 * Where public content comes from.
 * - `CONTENT_SOURCE=seed`: always the typed seed files in src/modules/<name>/content.
 * - `CONTENT_SOURCE=db`: the database (Neon, or local PGlite when DATABASE_URL is unset).
 * - unset (auto): the database when DATABASE_URL is set, otherwise the seed files.
 * A build with no DATABASE_URL always uses the seed: PGlite allows one process per folder
 * and `next build` renders pages in several workers.
 */
export function contentFromDb(source: Record<string, string | undefined> = process.env): boolean {
  const mode = source.CONTENT_SOURCE;
  if (mode === "seed") return false;
  const building = source.NEXT_PHASE === "phase-production-build";
  if (!source.DATABASE_URL && building) return false;
  if (mode === "db") return true;
  return Boolean(source.DATABASE_URL);
}

/**
 * Scopes cached content to one deployment. Vercel keeps `unstable_cache` entries across
 * deployments, so without this a deploy whose migration or seed changed rows would keep serving
 * the previous deployment's copy until an admin edit. Admin writes still revalidate by tag.
 */
export function contentCacheScope(source: Record<string, string | undefined> = process.env): string {
  return source.VERCEL_DEPLOYMENT_ID || source.VERCEL_GIT_COMMIT_SHA || "local";
}

/** Cache tags, one per table. Admin writes call revalidateTag on them. */
export const CONTENT_TAGS = {
  services: "content:services",
  projects: "content:projects",
  posts: "content:posts",
  log: "content:log",
  people: "content:people",
  jobs: "content:jobs",
  settings: "content:settings",
  shop: "content:shop",
  assistant: "content:assistant",
  /** The owner's wording for system emails (email_copy). */
  email: "content:email",
  showcase: "content:showcase",
  /** Page builder: published page snapshots (Phase 5c). */
  pages: "content:pages",
  /** Site globals: nav, footer, theme, announcement, error pages, microcopy strings. */
  site: "content:site",
} as const;

export type ContentTag = (typeof CONTENT_TAGS)[keyof typeof CONTENT_TAGS];

/**
 * Reads public content: from the database (cached under `tag`, refreshed on publish) when
 * the DB is the source, else from the seed. A database error falls back to the seed and is
 * logged, so a broken connection never takes the public site down.
 */
export async function readContent<T>(opts: {
  tag: ContentTag;
  key: string[];
  db: (db: Db) => Promise<T>;
  seed: () => T | Promise<T>;
}): Promise<T> {
  if (!contentFromDb()) return opts.seed();
  try {
    const cached = unstable_cache(() => opts.db(getDb()), [contentCacheScope(), opts.tag, ...opts.key], { tags: [opts.tag] });
    return await cached();
  } catch (err) {
    console.error(
      JSON.stringify({ event: "content.db_read_failed", tag: opts.tag, key: opts.key, error: (err as Error).message }),
    );
    return opts.seed();
  }
}
