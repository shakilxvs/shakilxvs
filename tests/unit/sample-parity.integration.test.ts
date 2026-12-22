import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { jobs, logPosts, pageSections, pages, people, siteSettings } from "@/lib/db/schema";
import { drops, products } from "@/modules/shop/schema";
import type { PGlite } from "@electric-sql/pglite";

// "Published" in the admin = on the live site. The dashboard's counts (loadLiveCounts) must equal
// what the public read API returns, with samples on and off, on production too.
vi.hoisted(() => {
  process.env.CONTENT_SOURCE = "db";
});
vi.mock("next/cache", () => ({
  updateTag: () => undefined,
  revalidateTag: () => undefined,
  revalidatePath: () => undefined,
  unstable_cache: (fn: () => unknown) => fn,
}));

const { setDb } = await import("@/lib/db");
const { seedContent } = await import("@/modules/content/seed");
const { loadLiveCounts } = await import("@/modules/samples/live");
const { removeAllSamples } = await import("@/modules/samples/remove");
const { listJobs } = await import("@/modules/recruitment");
const { listLogPosts } = await import("@/modules/log");
const { listPeople, getPerson } = await import("@/modules/people");
const { listTestimonials } = await import("@/modules/showcase");
const { listPractices } = await import("@/modules/services");
const { listProjects } = await import("@/modules/projects");
const { listPosts } = await import("@/modules/blog");
const { listShopProducts, listShopDrops } = await import("@/modules/shop/queries");

let db: Db;
let client: PGlite;

async function setSamples(on: boolean) {
  await db.update(siteSettings).set({ showPlaceholders: on }).where(eq(siteSettings.id, 1));
}

async function publicCounts() {
  const [svc, prj, pst, log, tst, ppl, job, prd, drp] = await Promise.all([
    listPractices(),
    listProjects(),
    listPosts(),
    listLogPosts(),
    listTestimonials(),
    listPeople(),
    listJobs(),
    listShopProducts(),
    listShopDrops(),
  ]);
  return {
    services: svc.length,
    projects: prj.length,
    posts: pst.length,
    log: log.length,
    testimonials: tst.length,
    people: ppl.length,
    jobs: job.length,
    products: prd.length,
    drops: drp.length,
  };
}

async function adminCounts() {
  const c = await loadLiveCounts(db);
  return Object.fromEntries(
    (["services", "projects", "posts", "log", "testimonials", "people", "jobs", "products", "drops"] as const).map((k) => [k, c.areas[k].live]),
  );
}

describe("admin counts equal the live site", () => {
  beforeAll(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    db = pg.db;
    setDb(db);
    await seedContent(db);
    await db.update(siteSettings).set({ shopEnabled: true }).where(eq(siteSettings.id, 1));
    // Sample roles are seeded as drafts (0034); the owner publishes one, as in Admin → Roles.
    await db.update(jobs).set({ status: "published", publishedAt: new Date() }).where(eq(jobs.slug, "motion-designer"));
  });

  it("seeds the sample roles as drafts", async () => {
    const seeded = await db.select().from(jobs).where(eq(jobs.sample, true));
    expect(seeded).toHaveLength(6);
    expect(seeded.filter((j) => j.status === "draft")).toHaveLength(5);
  });

  it("seeds five published sample team members, on by default", async () => {
    const c = await loadLiveCounts(db);
    expect(c.showSamples).toBe(true);
    const samples = await db.select().from(people).where(eq(people.sample, true));
    expect(samples).toHaveLength(5);
    expect(samples.every((p) => p.status === "active" && p.visibility === "public" && p.photo)).toBe(true);
    expect((await listPeople()).filter((p) => p.sample)).toHaveLength(5);
  });

  it("matches with sample content on", async () => {
    await setSamples(true);
    const [admin, site] = await Promise.all([adminCounts(), publicCounts()]);
    expect(admin).toEqual(site);
    const c = await loadLiveCounts(db);
    expect(c.samplesLive).toBeGreaterThan(0);
    expect(c.areas.jobs.samplesLive).toBeGreaterThan(0);
    expect(c.areas.people.samplesLive).toBe(5);
  });

  it("matches with sample content off, and hides every sample", async () => {
    await setSamples(false);
    const [admin, site] = await Promise.all([adminCounts(), publicCounts()]);
    expect(admin).toEqual(site);
    const c = await loadLiveCounts(db);
    expect(c.samplesLive).toBe(0);
    expect(c.areas.jobs.samplesHidden).toBeGreaterThan(0);
    expect(await getPerson("hannah-brooks")).toBeNull();
    await setSamples(true);
  });

  it("shows samples on production too (the old 7-in-admin, 1-on-site bug)", async () => {
    const prev = process.env.VERCEL_ENV;
    process.env.VERCEL_ENV = "production";
    try {
      const [admin, site] = await Promise.all([adminCounts(), publicCounts()]);
      expect(admin).toEqual(site);
      expect(site.jobs).toBe((await db.select().from(jobs).where(eq(jobs.status, "published"))).length);
    } finally {
      process.env.VERCEL_ENV = prev;
    }
  });

  it("removes all samples without deleting anything, and the counts still match", async () => {
    const before = await db.select().from(logPosts);
    const removed = await removeAllSamples(db, null);
    expect(removed.people).toBe(5);
    expect(removed.log + removed.jobs).toBeGreaterThan(0);
    expect(await db.select().from(logPosts)).toHaveLength(before.length);
    const c = await loadLiveCounts(db);
    expect(c.samplesLive).toBe(0);
    expect(c.samplesTotal).toBe(0);
    expect(await adminCounts()).toEqual(await publicCounts());
  });
});

// drizzle/0018_sample_parity.sql against a database that looks like production before it ran.
const SQL = readFileSync(path.join(process.cwd(), "drizzle/0018_sample_parity.sql"), "utf8").split("--> statement-breakpoint");
const run = async () => {
  for (const stmt of SQL) if (stmt.trim()) await client.exec(stmt);
};
const SEO = { title: "", description: "", image: null, noindex: false };

describe("0018_sample_parity migration", () => {
  beforeEach(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client); // 0018 runs here on an empty database and changes nothing.
    db = pg.db;
    client = pg.client;
  });

  async function seedOldState() {
    await db.insert(siteSettings).values({ id: 1, showPlaceholders: false }).onConflictDoUpdate({ target: siteSettings.id, set: { showPlaceholders: false } });
    await db.insert(people).values([
      { handle: "placeholder-1", name: "[Team member]", role: "[Role]", discipline: "design", placeholder: true, status: "active", visibility: "public" },
      { handle: "real-person", name: "Real Person", role: "Engineer", discipline: "engineering", status: "active", visibility: "public" },
    ]);
    const page = async (slug: string, types: string[], props: Record<string, Record<string, unknown>> = {}) => {
      const sections = types.map((type, i) => ({ id: `${slug}-${i}`, type, props: props[type] ?? {}, visible: true }));
      const [row] = await db
        .insert(pages)
        .values({ slug, kind: "system", title: slug, status: "published", published: { title: slug, seo: SEO, sections } })
        .returning({ id: pages.id });
      await db.insert(pageSections).values(types.map((type, i) => ({ pageId: row.id, sortOrder: i + 1, type, props: props[type] ?? {} })));
      return row.id;
    };
    await page("about", ["about.hero", "about.founder", "logos", "about.remote", "cta"]);
    await page("work", ["work.grid", "logos", "cta"]);
    await page("careers", ["careers.hero", "careers.work"], { "careers.hero": { hubWelcome: "Welcome, [name]", title: "Careers" } });
  }

  const draftTypes = async (slug: string) => {
    const [p] = await db.select().from(pages).where(eq(pages.slug, slug));
    const rows = await db.select().from(pageSections).where(eq(pageSections.pageId, p.id)).orderBy(pageSections.sortOrder);
    return { draft: rows.map((r) => r.type), live: p.published!.sections.map((s) => s.type), page: p, rows };
  };

  it("hides the old slots, turns samples on, fixes the hub text and adds the new sections, once", async () => {
    await seedOldState();
    await run();
    await run(); // idempotent

    const [settings] = await db.select().from(siteSettings);
    expect(settings.showPlaceholders).toBe(true);
    const ppl = await db.select().from(people);
    expect(ppl.find((p) => p.placeholder)?.visibility).toBe("hidden");
    expect(ppl.find((p) => p.handle === "real-person")?.visibility).toBe("public");

    const about = await draftTypes("about");
    expect(about.draft).toEqual(["about.hero", "about.founder", "about.team", "logos", "about.remote", "cta"]);
    expect(about.live).toEqual(about.draft);
    const teamDraft = about.rows.find((r) => r.type === "about.team")!;
    const teamLive = about.page.published!.sections.find((s) => s.type === "about.team")!;
    expect(teamLive.id).toBe(teamDraft.id);
    expect(teamLive.props).toEqual(teamDraft.props);

    const work = await draftTypes("work");
    expect(work.draft).toEqual(["work.grid", "testimonials", "logos", "cta"]);
    expect(work.live).toEqual(work.draft);

    const careers = await draftTypes("careers");
    expect(careers.rows[0].props.hubWelcome).toBe("Welcome back");
    expect(careers.page.published!.sections[0].props.hubWelcome).toBe("Welcome back");
    expect(careers.page.published!.sections[0].props.title).toBe("Careers");
  });

  it("leaves an owner's own hub greeting and existing sections alone", async () => {
    await seedOldState();
    await db.update(pageSections).set({ props: { hubWelcome: "Hi there" } }).where(eq(pageSections.type, "careers.hero"));
    await run();
    const careers = await draftTypes("careers");
    expect(careers.rows[0].props.hubWelcome).toBe("Hi there");
  });
});

// drizzle/0027_public_no_sample_marks.sql: public slugs and copy never say "sample".
const SQL_0027 = readFileSync(path.join(process.cwd(), "drizzle/0027_public_no_sample_marks.sql"), "utf8").split("--> statement-breakpoint");
const run0027 = async () => {
  for (const stmt of SQL_0027) if (stmt.trim()) await client.exec(stmt);
};
const OLD_NOTE = "\n\nThis is a sample product. Replace it or archive it before the shop opens.";

describe("0027_public_no_sample_marks migration", () => {
  beforeEach(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client); // 0027 runs here on an empty database and changes nothing.
    db = pg.db;
    client = pg.client;
  });

  async function seedOldState() {
    const post = (slug: string, type: "text" | "audio" | "video", caption: string) => ({ slug, type, title: slug, caption, sample: true, status: "published" as const });
    await db.insert(logPosts).values([
      post("sample-note-1", "text", "Slow mornings, better code. Same rule every week."),
      post("sample-audio-1", "audio", "A voice memo slot. Audio posts play here once uploaded."),
      post("sample-video-1", "video", "My own words about the ferry."),
    ]);
    const [drop] = await db
      .insert(drops)
      .values({
        slug: "sample-drop",
        name: "Sample drop",
        number: 0,
        story:
          "A sample drop so the shop has something to show while it is being set up. Replace it with the first real drop, then archive this one.\n\nEvery product here is a labelled sample.",
        sample: true,
        status: "published",
      })
      .returning({ id: drops.id });
    await db.insert(products).values([
      { slug: "sample-studio-tee", name: "Studio Tee", dropId: drop.id, description: "Heavyweight cotton." + OLD_NOTE, sample: true, status: "published" },
      { slug: "sample-everyday-runner", name: "Everyday Runner", dropId: drop.id, description: "Knit upper." + OLD_NOTE, sample: true, status: "published" },
      // The owner already made a product at the new slug: the sample keeps its old one.
      { slug: "field-notes-pdf", name: "Owner's PDF", description: "The owner's own product.", status: "published" },
      { slug: "sample-field-notes-pdf", name: "Field Notes PDF", type: "digital", pricing: "free", description: "A free PDF." + OLD_NOTE, sample: true, status: "published" },
    ]);
    const hub = { hubTag: "Sample", hubLabel: "Sample preview of the team hub: a first-week checklist", title: "Careers" };
    const sections = [{ id: "c-0", type: "careers.hero", props: hub, visible: true }];
    const [careers] = await db
      .insert(pages)
      .values({ slug: "careers", kind: "system", title: "careers", status: "published", published: { title: "careers", seo: SEO, sections } })
      .returning({ id: pages.id });
    await db.insert(pageSections).values({ pageId: careers.id, sortOrder: 1, type: "careers.hero", props: hub });
    const tabs = [
      { label: "Platforms", url: "ops.example.com/today", pastel: 1, mock: "ops" },
      { label: "Commerce", url: "shop.owner.dev", pastel: 2, mock: "store" },
      { label: "AI & automation", url: "support.example.com/inbox", pastel: 4, mock: "support" },
    ];
    const homeSections = [
      { id: "h-0", type: "home.hero", props: { lead: "Hi", tabs }, visible: true },
      { id: "h-1", type: "cta", props: {}, visible: true },
    ];
    const [home] = await db
      .insert(pages)
      .values({ slug: "home", kind: "system", title: "home", status: "published", published: { title: "home", seo: SEO, sections: homeSections } })
      .returning({ id: pages.id });
    await db.insert(pageSections).values({ pageId: home.id, sortOrder: 1, type: "home.hero", props: { lead: "Hi", tabs } });
  }

  it("renames sample slugs and drops sample copy, once, without touching the owner's edits", async () => {
    await seedOldState();
    await run0027();
    await run0027(); // idempotent

    const posts = await db.select().from(logPosts);
    const bySlug = (s: string) => posts.find((p) => p.slug === s);
    expect(posts.map((p) => p.slug).sort()).toEqual(["ferry-ride-early-fog", "rain-on-the-tin-roof", "slow-mornings"]);
    expect(bySlug("rain-on-the-tin-roof")?.caption).toBe("Rain on the tin roof, a short voice memo.");
    expect(bySlug("ferry-ride-early-fog")?.caption).toBe("My own words about the ferry.");
    expect(bySlug("slow-mornings")?.caption).toBe("Slow mornings, better code. Same rule every week.");

    const [drop] = await db.select().from(drops);
    expect(drop).toMatchObject({ slug: "studio-basics", name: "Studio basics" });
    expect(drop.story).not.toMatch(/sample/i);

    const prods = await db.select().from(products);
    expect(prods.map((p) => p.slug).sort()).toEqual(["everyday-runner", "field-notes-pdf", "sample-field-notes-pdf", "studio-tee"]);
    expect(prods.find((p) => p.slug === "studio-tee")?.description).toBe("Heavyweight cotton.");
    expect(prods.find((p) => p.slug === "field-notes-pdf")?.description).toBe("The owner's own product.");
    for (const p of prods) expect(p.description).not.toMatch(/sample/i);

    const [careers] = await db.select().from(pages).where(eq(pages.slug, "careers"));
    const [draft] = await db.select().from(pageSections).where(eq(pageSections.pageId, careers.id));
    for (const props of [draft.props, careers.published!.sections[0].props]) {
      expect(props).toEqual({ hubTag: "", hubLabel: "Preview of the team hub: a first-week checklist", title: "Careers" });
    }

    const [home] = await db.select().from(pages).where(eq(pages.slug, "home"));
    const [heroDraft] = await db.select().from(pageSections).where(eq(pageSections.pageId, home.id));
    for (const props of [heroDraft.props, home.published!.sections[0].props]) {
      expect(props.lead).toBe("Hi");
      expect((props.tabs as { url: string; label: string }[]).map((t) => t.url)).toEqual(["Ops console, today", "shop.owner.dev", "Support inbox"]);
    }
    expect(home.published!.sections.map((x) => x.type)).toEqual(["home.hero", "cta"]);
  });

  it("keeps a hub card tag the owner wrote", async () => {
    await seedOldState();
    await db.update(pageSections).set({ props: { hubTag: "New", hubLabel: "Sample preview of the team hub: a first-week checklist" } }).where(eq(pageSections.type, "careers.hero"));
    await run0027();
    const [draft] = await db.select().from(pageSections).where(eq(pageSections.type, "careers.hero"));
    expect(draft.props).toEqual({ hubTag: "New", hubLabel: "Preview of the team hub: a first-week checklist" });
  });
});
