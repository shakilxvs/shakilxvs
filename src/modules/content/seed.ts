import { sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Db } from "@/lib/db";
import { clientLogos, jobs, logPosts, people, posts, projects, services, siteSettings } from "@/lib/db/schema";
import { POSTS } from "@/modules/blog/content";
import { postToRow } from "@/modules/blog/repo";
import { LOG_POSTS } from "@/modules/log/content";
import { logPostToRow } from "@/modules/log/repo";
import { SAMPLE_POSTS } from "@/modules/log/samples";
import { PEOPLE } from "@/modules/people/content";
import { personToRow } from "@/modules/people/repo";
import { PROJECTS } from "@/modules/projects/content";
import { projectToRow } from "@/modules/projects/repo";
import { JOBS } from "@/modules/recruitment/content";
import { jobToRow } from "@/modules/recruitment/repo";
import { PRACTICES } from "@/modules/services/content";
import { practiceToRow } from "@/modules/services/repo";
import { seedSettings } from "@/modules/settings/defaults";
import { CLIENT_MARKS } from "@/modules/showcase/content";
import { markToRow } from "@/modules/showcase/repo";
import { seedShop } from "@/modules/shop/seed";
import { dbSeedSystemPages } from "@/modules/site/pages-repo";

export type SeedReport = Record<string, { inserted: number; total: number }>;

/** Columns that are never overwritten by a forced re-seed. */
const KEEP = new Set(["id", "createdAt"]);

async function upsert<T extends Record<string, unknown>>(
  db: Db,
  table: PgTable,
  key: string,
  rows: T[],
  force: boolean,
): Promise<{ inserted: number; total: number }> {
  if (!rows.length) return { inserted: 0, total: 0 };
  const target = (table as unknown as Record<string, never>)[key];
  const base = db.insert(table).values(rows);
  const cols = Object.keys(rows[0]).filter((c) => !KEEP.has(c) && c !== key);
  const set = Object.fromEntries(cols.map((c) => [c, sql.raw(`excluded."${snake(c)}"`)]));
  const result = force
    ? await base.onConflictDoUpdate({ target, set }).returning({ inserted: sql<boolean>`(xmax = 0)` })
    : await base.onConflictDoNothing({ target }).returning({ inserted: sql<boolean>`true` });
  return { inserted: result.filter((r) => r.inserted).length, total: rows.length };
}

const snake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/**
 * Loads the typed seed content (src/modules/<name>/content) into the CMS tables.
 * Idempotent: rows are matched by slug/handle and existing rows are left alone, so edits made
 * in the admin survive a re-run. `force` overwrites seeded rows with the seed values.
 */
export async function seedContent(db: Db, opts: { force?: boolean } = {}): Promise<SeedReport> {
  const force = Boolean(opts.force);
  const report: SeedReport = {};
  report.services = await upsert(db, services, "slug", PRACTICES.map(practiceToRow), force);
  report.projects = await upsert(db, projects, "slug", PROJECTS.map(projectToRow), force);
  report.posts = await upsert(db, posts, "slug", POSTS.map(postToRow), force);
  report.log_posts = await upsert(db, logPosts, "slug", [...LOG_POSTS, ...SAMPLE_POSTS].map(logPostToRow), force);
  report.people = await upsert(db, people, "handle", PEOPLE.map(personToRow), force);
  report.jobs = await upsert(db, jobs, "slug", JOBS.map((j, i) => jobToRow(j, i)), force);
  report.site_settings = await upsert(db, siteSettings, "id", [{ id: 1, ...seedSettings() }], force);
  report.client_logos = await upsert(db, clientLogos, "name", CLIENT_MARKS.map(markToRow), force);
  report.shop_products = await seedShop(db, { force });
  report.pages = await dbSeedSystemPages(db, { force });
  return report;
}
