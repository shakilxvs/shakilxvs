import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { siteSettings, testimonials } from "@/lib/db/schema";
import { dbListTestimonials } from "@/modules/showcase/repo";
import type { PGlite } from "@electric-sql/pglite";

// drizzle/0030_testimonials_collection.sql: additive columns only. Run again over a database that
// already has testimonials and settings, nothing the owner saved may change.
const SQL = readFileSync(path.join(process.cwd(), "drizzle/0030_testimonials_collection.sql"), "utf8").split("--> statement-breakpoint");

let db: Db;
let client: PGlite;
const run = async () => {
  for (const stmt of SQL) if (stmt.trim()) await client.exec(stmt);
};

describe("0030_testimonials_collection migration", () => {
  beforeEach(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    db = pg.db;
    client = pg.client;
  });

  it("is idempotent and leaves existing testimonials and settings as they were", async () => {
    await db.insert(siteSettings).values({ id: 1, contactEmail: "hey@shakilxvs.com", replyWindow: "one working day" }).onConflictDoNothing();
    await db.update(siteSettings).set({ replyWindow: "one working day" }).where(eq(siteSettings.id, 1));
    await db.insert(testimonials).values({
      quote: "They shipped on time.",
      name: "Rina",
      role: "Founder",
      company: "Acme",
      source: "legacy:reviews/1",
      status: "published",
      featured: true,
    });
    const before = await db.select().from(testimonials);
    const [settingsBefore] = await db.select().from(siteSettings);

    await run();
    await run();

    const after = await db.select().from(testimonials);
    expect(after).toEqual(before);
    expect(after[0]).toMatchObject({ photo: null, logo: null, sourceUrl: "", pending: false });
    const [settingsAfter] = await db.select().from(siteSettings);
    expect(settingsAfter).toEqual(settingsBefore);
    expect(settingsAfter.testimonialLink).toBe("");
  });

  it("never lists a sent-in testimonial until it is approved", async () => {
    await db.insert(testimonials).values([
      { quote: "Approved words.", name: "Rina", source: "manual:a", status: "published", photo: { path: "p/rina", alt: "", width: 400, height: 400 } },
      { quote: "Waiting words.", name: "Sam", source: "request:b", status: "published", pending: true, contactEmail: "sam@example.com" },
      { quote: "Hidden words.", name: "Ola", source: "manual:c", status: "draft" },
    ]);
    const list = await dbListTestimonials(db);
    expect(list.map((t) => t.name)).toEqual(["Rina"]);
    expect(list[0].photo).toMatchObject({ path: "p/rina" });
    // Private fields stay in the database.
    expect(JSON.stringify(list)).not.toContain("sam@example.com");
    expect(list[0]).not.toHaveProperty("contactEmail");
  });
});
