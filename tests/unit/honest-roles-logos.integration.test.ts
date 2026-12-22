import { readFileSync } from "node:fs";
import path from "node:path";
import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { clientLogos, jobs, siteSettings, users } from "@/lib/db/schema";
import { SAMPLE_LOGOS, sampleImage } from "@/modules/media/samples";
import { JOBS } from "@/modules/recruitment/content";
import { jobToRow } from "@/modules/recruitment/repo";
import { seedSettings } from "@/modules/settings/defaults";
import { dbListClientMarks, markToRow } from "@/modules/showcase/repo";
import type { PGlite } from "@electric-sql/pglite";

// drizzle/0034_honest_roles_logos.sql against a database seeded the old way: the six sample roles
// published and taking applications, and the wall showing 12 sample brand logos.
const SQL = readFileSync(path.join(process.cwd(), "drizzle/0034_honest_roles_logos.sql"), "utf8").split("--> statement-breakpoint");

let db: Db;
let client: PGlite;
const run = async () => {
  for (const stmt of SQL) if (stmt.trim()) await client.exec(stmt);
};

/** The old seed: every sample role published, the sample marks visible, the wall on. */
async function seedOldState() {
  await db.insert(jobs).values(JOBS.map((j, i) => ({ ...jobToRow(j, i), status: "published" as const, publishedAt: new Date(`${j.postedAt}T00:00:00Z`) })));
  await db.insert(clientLogos).values(SAMPLE_LOGOS.map((l, i) => markToRow({ name: l.name, logo: sampleImage(l), href: "" }, i)));
  await db
    .insert(siteSettings)
    .values({ id: 1, ...seedSettings(), showClientLogos: true })
    .onConflictDoUpdate({ target: siteSettings.id, set: { showClientLogos: true } });
}

const status = async (slug: string) => (await db.select().from(jobs).where(eq(jobs.slug, slug)))[0];
const wallOn = async () => (await db.select().from(siteSettings).where(eq(siteSettings.id, 1)))[0].showClientLogos;

describe("0034_honest_roles_logos migration", () => {
  beforeEach(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    db = pg.db;
    client = pg.client;
  });

  it("moves the untouched sample roles to drafts and keeps the real and owner-touched ones", async () => {
    await seedOldState();
    const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com" }).returning();
    // Saved in the admin: never moved, even with the seed's words.
    await db.update(jobs).set({ updatedBy: owner.id }).where(eq(jobs.slug, "motion-designer"));
    // Reworded outside the admin: no longer matches the seed, so it stays too.
    await db.update(jobs).set({ title: "Growth Lead" }).where(eq(jobs.slug, "growth-marketer"));
    await run();

    for (const slug of ["senior-full-stack-engineer", "mobile-engineer", "product-designer", "ai-engineer"]) {
      const j = await status(slug);
      expect(j.status, slug).toBe("draft");
      expect(j.publishedAt, slug).toBeNull();
    }
    expect((await status("motion-designer")).status).toBe("published");
    expect((await status("growth-marketer")).status).toBe("published");
    // The real role (drizzle/0015) is not a sample: untouched.
    const real = await status("social-media-marketing");
    expect(real.sample).toBe(false);
    expect(real.status).toBe("published");
  });

  it("switches the wall off and hides the seeded marks when it shows nothing else", async () => {
    await seedOldState();
    await run();
    expect(await wallOn()).toBe(false);
    const marks = await db.select().from(clientLogos);
    expect(marks).toHaveLength(12);
    expect(marks.every((m) => !m.visible)).toBe(true);
  });

  it("keeps the wall on when the owner added a real mark, and lists only that one", async () => {
    await seedOldState();
    const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com" }).returning();
    await db.insert(clientLogos).values({ name: "Acme Dental", logo: null, href: "", visible: true, sortOrder: 0, updatedBy: owner.id });
    // An edited sample mark keeps its row as it is, but the wall still skips its sample logo.
    await db.update(clientLogos).set({ updatedBy: owner.id }).where(eq(clientLogos.name, "Lumora"));
    await run();

    expect(await wallOn()).toBe(true);
    const visible = await db.select().from(clientLogos).where(eq(clientLogos.visible, true)).orderBy(asc(clientLogos.name));
    expect(visible.map((m) => m.name)).toEqual(["Acme Dental", "Lumora"]);
    expect((await dbListClientMarks(db)).map((m) => m.name)).toEqual(["Acme Dental"]);
  });

  it("is idempotent", async () => {
    await seedOldState();
    await run();
    const snap = async () =>
      JSON.parse(
        JSON.stringify(
          { j: await db.select().from(jobs).orderBy(asc(jobs.slug)), l: await db.select().from(clientLogos).orderBy(asc(clientLogos.name)), s: await db.select().from(siteSettings) },
          (k, v) => (k === "updatedAt" ? undefined : v),
        ),
      );
    const first = await snap();
    await run();
    expect(await snap()).toEqual(first);
  });
});
