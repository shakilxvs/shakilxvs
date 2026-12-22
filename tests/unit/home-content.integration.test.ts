import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { clientLogos, pageSections, pages, projects, testimonials } from "@/lib/db/schema";
import { seedContent } from "@/modules/content/seed";
import { dbListClientMarks, dbListTestimonials } from "@/modules/showcase/repo";
import { dbListProjects } from "@/modules/projects/repo";
import type { PGlite } from "@electric-sql/pglite";

// drizzle/0016_home_content.sql against a database that looks like production before it ran:
// legacy projects featured, a Shopify review featured, text-only client marks, the old home copy.
const SQL = readFileSync(path.join(process.cwd(), "drizzle/0016_home_content.sql"), "utf8").split("--> statement-breakpoint");
const PICK = "legacy:reviews/4z1uK8zHUcbNqqvGM7Ue";
const OLD_LEAD = "Recent sites and stores, live for real clients.";
const NEW_LEAD = "Concept builds, one for each of our practices. Client sites and stores are in the full archive.";

let db: Db;
let client: PGlite;

async function runMigration() {
  for (const stmt of SQL) if (stmt.trim()) await client.exec(stmt);
}

const workSection = (props: Record<string, unknown>) => ({ type: "home.work", props, visible: true });

async function seedOldState(opts: { pickPublished?: boolean } = {}) {
  const img = { path: "v1/x.png", alt: "x", width: 10, height: 10 };
  await db.insert(projects).values([
    { slug: "waypoint-dentistry-website", title: "Waypoint", practice: "websites-platforms", featured: true, status: "published", sortOrder: 1, image: img },
    { slug: "rosalia-boutique-shopify-store", title: "Rosalia", practice: "commerce-engineering", featured: true, status: "published", sortOrder: 3, image: img },
    { slug: "pelli-shoes-shopify-store", title: "Pelli", practice: "commerce-engineering", featured: false, status: "published", sortOrder: 9, image: img },
  ]);
  await db.insert(testimonials).values([
    { quote: "Great Shopify store.", name: "A", source: "legacy:reviews/shopify", featured: true, status: "published" },
    { quote: "Real words.", name: "Yassin", source: PICK, featured: false, status: opts.pickPublished === false ? "draft" : "published", sortOrder: 5 },
    { quote: "Another.", name: "B", source: "legacy:reviews/other", featured: false, status: "published" },
  ]);
  await db.insert(clientLogos).values([
    { name: "Waypoint Dentistry", href: "/work/waypoint-dentistry-website", sortOrder: 1 },
    { name: "Pelli", href: "/work/pelli-shoes-shopify-store", sortOrder: 2 },
    { name: "A real client the owner added", href: "", sortOrder: 3 },
  ]);
  const snapshot = {
    title: "Home",
    seo: { title: "", description: "", image: null, noindex: false },
    sections: [
      { id: "a", type: "home.hero", props: { lines: ["Hi"] }, visible: true },
      { id: "b", ...workSection({ title: "Selected work", lead: OLD_LEAD, count: 3, action: { label: "See all work", href: "/work" } }) },
    ],
  };
  const [home] = await db
    .insert(pages)
    .values({ slug: "home", kind: "system", title: "Home", status: "published", published: snapshot })
    .returning({ id: pages.id });
  const [about] = await db
    .insert(pages)
    .values({ slug: "edited", kind: "custom", title: "Edited", status: "published", published: { ...snapshot, sections: [{ id: "c", ...workSection({ lead: "My own words", count: 4 }) }] } })
    .returning({ id: pages.id });
  await db.insert(pageSections).values([
    { pageId: home.id, sortOrder: 0, type: "home.hero", props: { lines: ["Hi"] } },
    { pageId: home.id, sortOrder: 1, type: "home.work", props: { title: "Selected work", lead: OLD_LEAD, count: 3 } },
    { pageId: about.id, sortOrder: 0, type: "home.work", props: { lead: "My own words", count: 4 } },
  ]);
}

beforeEach(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client); // 0016 runs here on an empty database and changes nothing.
  db = pg.db;
  client = pg.client;
});

describe("0016_home_content migration", () => {
  it("moves the home page to concepts, the picked review and sample marks, touching only old values", async () => {
    await seedOldState();
    await runMigration();

    const featured = (await db.select().from(projects)).filter((p) => p.featured).map((p) => p.slug);
    expect(featured).toEqual([]);
    expect(await db.select().from(projects)).toHaveLength(3); // nothing deleted

    const shown = await dbListTestimonials(db);
    expect(shown[0].quote).toBe("Real words.");
    expect((await db.select().from(testimonials)).filter((t) => t.featured).map((t) => t.source)).toEqual([PICK]);
    expect(shown.find((t) => t.name === "A")?.quote).toBe("Great Shopify store."); // quotes untouched

    const logos = await db.select().from(clientLogos);
    expect(logos).toHaveLength(3);
    expect(logos.filter((l) => l.visible).map((l) => l.name)).toEqual(["A real client the owner added"]);

    const sections = await db.select().from(pageSections).where(eq(pageSections.type, "home.work"));
    const byLead = Object.fromEntries(sections.map((s) => [String(s.props.lead), s.props]));
    expect(byLead[NEW_LEAD]).toMatchObject({ title: "Selected work", count: 6 });
    expect(byLead["My own words"]).toEqual({ lead: "My own words", count: 4 }); // admin edits kept

    const [home] = await db.select().from(pages).where(eq(pages.slug, "home"));
    expect(home.published?.sections[0]).toEqual({ id: "a", type: "home.hero", props: { lines: ["Hi"] }, visible: true });
    expect(home.published?.sections[1].props).toEqual({ title: "Selected work", lead: NEW_LEAD, count: 6, action: { label: "See all work", href: "/work" } });
    const [edited] = await db.select().from(pages).where(eq(pages.slug, "edited"));
    expect(edited.published?.sections[0].props).toEqual({ lead: "My own words", count: 4 });
  });

  it("is idempotent", async () => {
    await seedOldState();
    await runMigration();
    const snap = async () => ({
      p: await db.select().from(projects),
      t: await db.select().from(testimonials),
      l: await db.select().from(clientLogos),
      s: await db.select().from(pageSections),
      g: await db.select().from(pages),
    });
    const strip = (x: Awaited<ReturnType<typeof snap>>) => JSON.parse(JSON.stringify(x, (k, v) => (k === "updatedAt" ? undefined : v)));
    const first = strip(await snap());
    await runMigration();
    expect(strip(await snap())).toEqual(first);
  });

  it("leaves testimonials alone when the picked review is not published", async () => {
    await seedOldState({ pickPublished: false });
    await runMigration();
    const featured = (await db.select().from(testimonials)).filter((t) => t.featured).map((t) => t.source);
    expect(featured).toEqual(["legacy:reviews/shopify"]);
  });

  it("then lets the insert-missing seed add the concepts, and no sample marks reach the wall", async () => {
    await seedOldState();
    await runMigration();
    await seedContent(db);
    const home = (await dbListProjects(db)).filter((p) => p.featured);
    expect(home).toHaveLength(6);
    expect(home.every((p) => p.tags.includes("Concept"))).toBe(true);
    const marks = await dbListClientMarks(db);
    expect(marks.find((m) => m.name === "Waypoint Dentistry")).toBeUndefined();
    // The seed adds no marks, and the wall never lists a sample logo (0034, ownerMark).
    expect(marks.filter((m) => m.logo?.path.startsWith("v1/samples/"))).toHaveLength(0);
  });
});
