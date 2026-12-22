import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { inquiries, rateLimits } from "@/lib/db/schema";
import { rateLimitDb } from "@/modules/forms/rate-limit";
import { briefSchema } from "@/modules/inquiries/schema";
import { storeInquiry } from "@/modules/inquiries/store";

// Real migrations on in-memory Postgres (PGlite). No network, no cloud DB.
let db: Db;

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
});

describe("rateLimitDb", () => {
  it("allows the budget, then blocks until the window ends", async () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect((await rateLimitDb(db, "form:k", 3, 60_000, t + i)).ok).toBe(true);
    const blocked = await rateLimitDb(db, "form:k", 3, 60_000, t + 10);
    expect(blocked).toEqual({ ok: false, remaining: 0, retryAfterSec: 60 });
    const next = await rateLimitDb(db, "form:k", 3, 60_000, t + 60_000);
    expect(next).toEqual({ ok: true, remaining: 2, retryAfterSec: 0 });
  });

  it("stores the window start in last_request and prefixes keys with form:", async () => {
    await rateLimitDb(db, "x:1", 5, 1000, 500);
    await rateLimitDb(db, "x:1", 5, 1000, 900);
    const [row] = await db.select().from(rateLimits).where(eq(rateLimits.key, "form:x:1"));
    expect(row).toMatchObject({ count: 2, lastRequest: 500 });
  });

  it("counts keys separately", async () => {
    expect((await rateLimitDb(db, "form:a", 1, 1000, 0)).ok).toBe(true);
    expect((await rateLimitDb(db, "form:b", 1, 1000, 0)).ok).toBe(true);
    expect((await rateLimitDb(db, "form:a", 1, 1000, 1)).ok).toBe(false);
  });
});

describe("storeInquiry", () => {
  it("maps a validated brief to an inquiries row", async () => {
    const brief = briefSchema.parse({
      type: "store",
      scope: ["Design"],
      budget: "Not sure yet",
      timeline: "Just exploring",
      deadline: "",
      name: "Test Person",
      email: "test@example.com",
      company: "Acme",
      message: "Hello",
      consent: "on",
    });
    const id = await storeInquiry(db, brief, "CO-TEST0001");
    const [row] = await db.select().from(inquiries).where(eq(inquiries.id, id));
    expect(row).toMatchObject({
      ref: "CO-TEST0001",
      type: "project",
      source: "form",
      status: "new",
      name: "Test Person",
      company: "Acme",
      message: "Hello",
    });
    expect(row.details).toEqual({
      projectType: "store",
      scope: ["Design"],
      budget: "Not sure yet",
      timeline: "Just exploring",
      deadline: "",
      consent: true,
    });
  });
});
