import "server-only";
import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Db } from "@/lib/db";
import { clientLogos, jobs, logPosts, people, posts, projects, services, siteSettings, testimonials } from "@/lib/db/schema";
import { ownerMark } from "@/modules/showcase/repo";
import { drops, products } from "@/modules/shop/schema";

/**
 * What the live site shows, counted straight from the database with the same rules the public
 * queries use (src/modules/samples/rules.ts). The admin dashboard and list pages read these, and
 * tests/unit/sample-parity.integration.test.ts checks them against the public read API.
 */

export type LiveArea = "services" | "projects" | "posts" | "log" | "testimonials" | "logos" | "people" | "jobs" | "products" | "drops";

export type LiveCount = {
  /** Rows marked published (people: active and public; logos: visible). */
  published: number;
  /** Of those, what the live site shows right now. */
  live: number;
  /** Sample rows on the live site. */
  samplesLive: number;
  /** Published sample rows the site hides because sample content is off. */
  samplesHidden: number;
  /** Drafts (not on the site yet). */
  draft: number;
};

export type LiveCounts = {
  showSamples: boolean;
  shopEnabled: boolean;
  areas: Record<LiveArea, LiveCount>;
  /** Sample rows on the live site, across every area. */
  samplesLive: number;
  /** Every sample row that is not archived or removed, live or not. */
  samplesTotal: number;
};

export async function getSampleSwitches(db: Db): Promise<{ showSamples: boolean; shopEnabled: boolean; showClientLogos: boolean }> {
  const [s] = await db
    .select({ showSamples: siteSettings.showPlaceholders, shopEnabled: siteSettings.shopEnabled, showClientLogos: siteSettings.showClientLogos })
    .from(siteSettings)
    .where(eq(siteSettings.id, 1))
    .limit(1);
  // No row yet: the column defaults (samples on, shop closed, logo wall off).
  return s ?? { showSamples: true, shopEnabled: false, showClientLogos: false };
}

const n = (v: unknown) => Number(v ?? 0);

async function countTable(db: Db, t: PgTable, published: SQL, draft: SQL | null, sample: PgColumn | null) {
  const s = sample ?? sql`false`;
  const [r] = await db
    .select({
      published: sql<number>`count(*) filter (where ${published})`,
      samples: sql<number>`count(*) filter (where ${published} and ${s})`,
      draft: draft ? sql<number>`count(*) filter (where ${draft})` : sql<number>`0`,
    })
    .from(t);
  return { published: n(r?.published), samples: n(r?.samples), draft: n(r?.draft) };
}

function area(c: { published: number; samples: number; draft: number }, showSamples: boolean, on = true): LiveCount {
  const samplesLive = on && showSamples ? c.samples : 0;
  const samplesHidden = on && !showSamples ? c.samples : 0;
  return { published: c.published, live: on ? c.published - samplesHidden : 0, samplesLive, samplesHidden, draft: c.draft };
}

export async function loadLiveCounts(db: Db): Promise<LiveCounts> {
  const sw = await getSampleSwitches(db);
  const pub = (c: PgColumn) => sql`${c} = 'published'`;
  const drf = (c: PgColumn) => sql`${c} = 'draft'`;
  const listed = and(eq(people.status, "active"), eq(people.visibility, "public"), eq(people.placeholder, false))!;
  const [svc, prj, pst, log, tst, lgo, ppl, job, prd, drp, sampleTotal] = await Promise.all([
    countTable(db, services, pub(services.status), drf(services.status), null),
    countTable(db, projects, pub(projects.status), drf(projects.status), null),
    countTable(db, posts, pub(posts.status), drf(posts.status), null),
    countTable(db, logPosts, pub(logPosts.status), drf(logPosts.status), logPosts.sample),
    countTable(db, testimonials, pub(testimonials.status), drf(testimonials.status), null),
    countTable(db, clientLogos, sql`${clientLogos.visible} and ${ownerMark}`, null, null),
    countTable(db, people, listed, eq(people.status, "pending"), people.sample),
    countTable(db, jobs, pub(jobs.status), drf(jobs.status), jobs.sample),
    countTable(db, products, pub(products.status), drf(products.status), products.sample),
    countTable(db, drops, pub(drops.status), drf(drops.status), drops.sample),
    countSamples(db),
  ]);
  const areas: Record<LiveArea, LiveCount> = {
    services: area(svc, sw.showSamples),
    projects: area(prj, sw.showSamples),
    posts: area(pst, sw.showSamples),
    log: area(log, sw.showSamples),
    testimonials: area(tst, sw.showSamples),
    logos: area(lgo, sw.showSamples, sw.showClientLogos),
    people: area(ppl, sw.showSamples),
    jobs: area(job, sw.showSamples),
    products: area(prd, sw.showSamples, sw.shopEnabled),
    drops: area(drp, sw.showSamples, sw.shopEnabled),
  };
  return {
    showSamples: sw.showSamples,
    shopEnabled: sw.shopEnabled,
    areas,
    samplesLive: Object.values(areas).reduce((a, c) => a + c.samplesLive, 0),
    samplesTotal: sampleTotal,
  };
}

/** Every sample row still in use (not archived, closed or removed), in all areas. */
export async function countSamples(db: Db): Promise<number> {
  const notArchived = (c: PgColumn) => sql`${c} <> 'archived'`;
  const rows = await Promise.all([
    db.select({ n: sql<number>`count(*)` }).from(logPosts).where(and(eq(logPosts.sample, true), notArchived(logPosts.status))),
    db.select({ n: sql<number>`count(*)` }).from(jobs).where(and(eq(jobs.sample, true), inArray(jobs.status, ["draft", "published", "paused", "under_review"]))),
    db.select({ n: sql<number>`count(*)` }).from(people).where(and(eq(people.sample, true), eq(people.status, "active"), inArray(people.visibility, ["public", "unlisted"]))),
    db.select({ n: sql<number>`count(*)` }).from(products).where(and(eq(products.sample, true), notArchived(products.status))),
    db.select({ n: sql<number>`count(*)` }).from(drops).where(and(eq(drops.sample, true), notArchived(drops.status))),
  ]);
  return rows.reduce((a, [r]) => a + n(r?.n), 0);
}
