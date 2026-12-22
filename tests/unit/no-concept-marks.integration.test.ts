import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { pageSections, pages, projects, services } from "@/lib/db/schema";
import { RENAMED_CONCEPT_SLUGS } from "@/lib/legacy-redirects";
import type { PGlite } from "@electric-sql/pglite";

// drizzle/0029_no_concept_marks.sql against a database that looks like production before it ran:
// the six studio explorations at their concept- slugs, a "Studio concept" client, "Concept." copy.
const SQL = readFileSync(path.join(process.cwd(), "drizzle/0029_no_concept_marks.sql"), "utf8").split("--> statement-breakpoint");
const SEO = { title: "", description: "", image: null, noindex: false };
const OLD_LEAD = "Concept builds, one for each of our practices. Client sites and stores are in the full archive.";
const NEW_LEAD = "Studio builds, one for each of our practices. Client sites and stores are in the full archive.";

let db: Db;
let client: PGlite;
const run = async () => {
  for (const stmt of SQL) if (stmt.trim()) await client.exec(stmt);
};

describe("0029_no_concept_marks migration", () => {
  beforeEach(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client); // 0028 runs here on an empty database and changes nothing.
    db = pg.db;
    client = pg.client;
  });

  async function seedOldState() {
    const concept = (slug: string, clientName: string, body: string) => ({
      slug,
      title: slug,
      client: clientName,
      practice: "websites-platforms",
      body,
      tags: ["Concept", "Dashboards"],
      status: "published" as const,
    });
    await db.insert(projects).values([
      concept("concept-warehouse-operations-platform", "Studio concept", "Concept. A mid-size 3PL runs its floor.\n\nWe sketched a platform."),
      concept("concept-homeware-storefront", "", "Concept. A studio potter sells vases."),
      // The owner rewrote this one's opening: only the bare "Concept." prefix is swapped.
      concept("concept-support-inbox-triage", "studio concept", "My own opening about a concept inbox."),
      concept("concept-courier-delivery-app", "", "Concept. A city courier company."),
      // The owner already made a project at the new slug: this one keeps its old slug.
      concept("concept-coffee-roaster-brand", "", "Concept. A roaster at weekend markets."),
      { slug: "coffee-roaster-brand", title: "Owner's roaster", client: "Bean & Co", practice: "creative-studio", status: "published" },
      concept("concept-lifecycle-growth-program", "", "Concept. A subscription box brand."),
      // A client project is never touched, whatever its words.
      { slug: "acme-site", title: "Acme site", client: "Acme Concept Stores", practice: "websites-platforms", body: "Concept. Their words.", status: "published" },
    ]);
    await db.insert(services).values({
      slug: "commerce-engineering",
      name: "Commerce",
      relatedProjects: ["acme-site", "concept-homeware-storefront", "concept-courier-delivery-app"],
    });
    const link = { label: "See the storefront", href: "/work/concept-homeware-storefront" };
    const homeSections = [
      { id: "h-0", type: "home.work", props: { title: "Selected work", lead: OLD_LEAD, count: 6 }, visible: true },
      { id: "h-1", type: "cta", props: { action: link }, visible: true },
    ];
    const [home] = await db
      .insert(pages)
      .values({ slug: "home", kind: "system", title: "home", status: "published", published: { title: "home", seo: SEO, sections: homeSections } })
      .returning({ id: pages.id });
    await db.insert(pageSections).values([
      { pageId: home.id, sortOrder: 1, type: "home.work", props: { title: "Selected work", lead: OLD_LEAD, count: 6 } },
      { pageId: home.id, sortOrder: 2, type: "cta", props: { action: link } },
    ]);
  }

  it("gives plain slugs, clears concept clients and copy, once, and leaves the owner's work alone", async () => {
    await seedOldState();
    await run();
    await run(); // idempotent

    const rows = await db.select().from(projects);
    const bySlug = (s: string) => rows.find((p) => p.slug === s);
    expect(rows.map((p) => p.slug).sort()).toEqual([
      "acme-site",
      "coffee-roaster-brand",
      "concept-coffee-roaster-brand",
      "courier-delivery-app",
      "homeware-storefront",
      "lifecycle-growth-program",
      "support-inbox-triage",
      "warehouse-operations-platform",
    ]);
    expect(bySlug("warehouse-operations-platform")).toMatchObject({
      client: "",
      body: "A studio exploration. A mid-size 3PL runs its floor.\n\nWe sketched a platform.",
    });
    expect(bySlug("homeware-storefront")?.body).toBe("A studio exploration. A studio potter sells vases.");
    expect(bySlug("support-inbox-triage")).toMatchObject({ client: "", body: "My own opening about a concept inbox." });
    expect(bySlug("coffee-roaster-brand")).toMatchObject({ title: "Owner's roaster", client: "Bean & Co" });
    expect(bySlug("acme-site")).toMatchObject({ client: "Acme Concept Stores", body: "Concept. Their words." });
    // No invented client names.
    for (const p of rows.filter((r) => r.tags.includes("Concept"))) expect(p.client).toBe("");

    const [svc] = await db.select().from(services);
    expect(svc.relatedProjects).toEqual(["acme-site", "homeware-storefront", "courier-delivery-app"]);

    const [home] = await db.select().from(pages).where(eq(pages.slug, "home"));
    const drafts = await db.select().from(pageSections).where(eq(pageSections.pageId, home.id)).orderBy(pageSections.sortOrder);
    for (const sections of [drafts.map((d) => d.props), home.published!.sections.map((s) => s.props)]) {
      expect(sections[0]).toEqual({ title: "Selected work", lead: NEW_LEAD, count: 6 });
      expect(sections[1]).toEqual({ action: { label: "See the storefront", href: "/work/homeware-storefront" } });
    }
    expect(home.published!.sections.map((s) => s.id)).toEqual(["h-0", "h-1"]);
  });

  it("keeps a home lead the owner wrote", async () => {
    const [home] = await db.insert(pages).values({ slug: "home", kind: "system", title: "home", status: "published" }).returning({ id: pages.id });
    await db.insert(pageSections).values({ pageId: home.id, sortOrder: 1, type: "home.work", props: { title: "Work", lead: "My own lead.", count: 3 } });
    await run();
    const [draft] = await db.select().from(pageSections).where(eq(pageSections.pageId, home.id));
    expect(draft.props).toEqual({ title: "Work", lead: "My own lead.", count: 3 });
  });

  it("renames exactly the slugs the 301s cover", () => {
    const sql = SQL.join("");
    for (const [from, to] of Object.entries(RENAMED_CONCEPT_SLUGS)) {
      expect(sql).toContain(`('${from}', '${to}')`);
      expect(to).not.toMatch(/concept/i);
    }
    expect(Object.keys(RENAMED_CONCEPT_SLUGS)).toHaveLength(6);
  });
});
