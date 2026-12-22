import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { pageSections, pages, projects } from "@/lib/db/schema";
import { dbListProjects } from "@/modules/projects/repo";
import { studioTagOf } from "@/modules/projects/types";
import { workGrid } from "@/modules/site/sections/work.defs";
import type { PGlite } from "@electric-sql/pglite";

// drizzle/0031_studio_build_tag.sql against a database that still has the old /work copy.
const SQL = readFileSync(path.join(process.cwd(), "drizzle/0031_studio_build_tag.sql"), "utf8").split("--> statement-breakpoint");
const OLD_LEAD = "Sites, stores and software, live for real clients.";
const OLD_SEO = "Selected work: websites, Shopify stores and custom software, live for real clients.";
const NEW_LEAD = "Client launches and studio builds.";
const NEW_SEO = "Selected work: client launches and studio builds, from websites and Shopify stores to custom software.";

let db: Db;
let client: PGlite;
const run = async () => {
  for (const stmt of SQL) if (stmt.trim()) await client.exec(stmt);
};

describe("0031_studio_build_tag migration", () => {
  beforeEach(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    db = pg.db;
    client = pg.client;
  });

  async function workPage(lead: string, description: string) {
    const props = { lines: ["Selected", "work"], lead, primary: { label: "Start a project", href: "/contact" } };
    const seo = { title: "Work", description, image: null, noindex: false };
    const sections = [
      { id: "w-0", type: "work.grid", props, visible: true },
      { id: "w-1", type: "cta", props: { title: "Your project could be next." }, visible: true },
    ];
    const [page] = await db
      .insert(pages)
      .values({ slug: "work", kind: "system", title: "Work", status: "published", seo, published: { title: "Work", seo, sections } })
      .returning({ id: pages.id });
    await db.insert(pageSections).values([
      { pageId: page.id, sortOrder: 1, type: "work.grid", props },
      { pageId: page.id, sortOrder: 2, type: "cta", props: { title: "Your project could be next." } },
    ]);
    return page.id;
  }

  it("moves the old built-in /work intro and description to the honest copy, once", async () => {
    const id = await workPage(OLD_LEAD, OLD_SEO);
    await run();
    await run(); // idempotent

    const [page] = await db.select().from(pages).where(eq(pages.id, id));
    const drafts = await db.select().from(pageSections).where(eq(pageSections.pageId, id)).orderBy(pageSections.sortOrder);
    expect(drafts[0].props).toMatchObject({ lead: NEW_LEAD, lines: ["Selected", "work"] });
    expect(drafts[1].props).toEqual({ title: "Your project could be next." });
    expect(page.published!.sections[0].props).toMatchObject({ lead: NEW_LEAD });
    expect(page.published!.sections.map((s) => s.id)).toEqual(["w-0", "w-1"]);
    expect(page.seo.description).toBe(NEW_SEO);
    expect(page.published!.seo.description).toBe(NEW_SEO);
    // The new built-in text is what a fresh page gets too.
    expect(workGrid.defaults.lead).toBe(NEW_LEAD);
  });

  it("keeps an intro and a description the owner wrote", async () => {
    const id = await workPage("Our favourite launches.", "My own description.");
    await run();
    const [page] = await db.select().from(pages).where(eq(pages.id, id));
    const [draft] = await db.select().from(pageSections).where(eq(pageSections.pageId, id));
    expect(draft.props).toMatchObject({ lead: "Our favourite launches." });
    expect(page.published!.sections[0].props).toMatchObject({ lead: "Our favourite launches." });
    expect(page.seo.description).toBe("My own description.");
  });

  it("tags every existing project without a client, and none with one", async () => {
    await db.insert(projects).values([
      { slug: "homeware-storefront", title: "Homeware storefront", client: "", practice: "commerce-engineering", status: "published" },
      { slug: "waypoint", title: "Waypoint", client: "Waypoint Dentistry", practice: "websites-platforms", status: "published" },
    ]);
    await run();
    const list = await dbListProjects(db);
    const tag = (slug: string) => studioTagOf(list.find((p) => p.slug === slug)!);
    expect(tag("homeware-storefront")).toBe("Studio build");
    expect(tag("waypoint")).toBeNull();

    await db.update(projects).set({ studioTag: "Own product" }).where(eq(projects.slug, "homeware-storefront"));
    expect(studioTagOf((await dbListProjects(db)).find((p) => p.slug === "homeware-storefront")!)).toBe("Own product");
    await db.update(projects).set({ showStudioTag: false }).where(eq(projects.slug, "homeware-storefront"));
    expect(studioTagOf((await dbListProjects(db)).find((p) => p.slug === "homeware-storefront")!)).toBeNull();
  });
});
