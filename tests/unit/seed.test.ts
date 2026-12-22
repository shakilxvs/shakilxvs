import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { jobs, people, services, siteSettings } from "@/lib/db/schema";
import { seedContent } from "@/modules/content/seed";
import { dbGetPractice, dbListPractices } from "@/modules/services/repo";
import { PRACTICES } from "@/modules/services/content";
import { PEOPLE } from "@/modules/people/content";
import { JOBS } from "@/modules/recruitment/content";

let db: Db;

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
});

describe("seedContent", () => {
  it("loads every seed table", async () => {
    const report = await seedContent(db);
    expect(report.services).toEqual({ inserted: PRACTICES.length, total: PRACTICES.length });
    expect(report.people.inserted).toBe(PEOPLE.length);
    expect(report.jobs.inserted).toBe(JOBS.length);
    expect(report.site_settings.inserted).toBe(1);
    // The seed's sample roles, plus the real role added by migration 0015.
    expect(await db.select().from(jobs)).toHaveLength(JOBS.length + 1);
    expect(await db.select().from(people)).toHaveLength(PEOPLE.length);
  });

  it("round-trips seed services through the DB mappers", async () => {
    const fromDb = await dbListPractices(db);
    expect(fromDb.map((p) => p.slug)).toEqual(PRACTICES.map((p) => p.slug));
    const first = await dbGetPractice(db, PRACTICES[0].slug);
    expect(first).toEqual(PRACTICES[0]);
  });

  it("is idempotent and keeps admin edits", async () => {
    await db.update(services).set({ name: "Edited in admin" }).where(eq(services.slug, PRACTICES[0].slug));
    const again = await seedContent(db);
    expect(Object.values(again).every((r) => r.inserted === 0)).toBe(true);
    const [row] = await db.select().from(services).where(eq(services.slug, PRACTICES[0].slug));
    expect(row.name).toBe("Edited in admin");
    expect(await db.select().from(siteSettings)).toHaveLength(1);
  });

  it("restores seed values with force", async () => {
    const forced = await seedContent(db, { force: true });
    expect(forced.services.inserted).toBe(0);
    const [row] = await db.select().from(services).where(eq(services.slug, PRACTICES[0].slug));
    expect(row.name).toBe(PRACTICES[0].name);
    expect(await db.select().from(services)).toHaveLength(PRACTICES.length);
  });
});
