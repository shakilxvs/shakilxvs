import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import {
  clients,
  inquiries,
  inquiryNotes,
  invoiceItems,
  invoices,
  legacyRecords,
  payments,
  projects,
  roles,
  siteSettings,
  testimonials,
  users,
} from "@/lib/db/schema";
import { applyPlan, canonical, fillEmpty } from "@/modules/legacy-import/apply";
import { buildPlan, clientFromTitle, legacyBlocksToMarkdown, practiceFor, publicLiveUrl } from "@/modules/legacy-import/map";
import { cleanDump, cloudinaryPath, fixBrandCase, rewriteCloud, toMinor, type LegacyDump } from "@/modules/legacy-import/normalize";

const CLOUD = "shakilxvs";

/** A small legacy Firestore export with every kind of document the import handles. */
function fixture(): LegacyDump {
  return {
    projects: [
      {
        id: "p1",
        data: {
          title: "LouLou – Undergarments Shopify Store",
          slug: "loulou-undergarments-shopify-store",
          description: "A clean store.",
          fullDescription: "LouLou is a store.",
          challenge: "Make it smooth.",
          solution: "Customized the theme.",
          results: "Sales up 40%.",
          metrics: "+40% CVR",
          tags: ["E-commerce", "Fashion"],
          category: "Design",
          thumbnailUrl: "https://res.cloudinary.com/dot2ulzin/image/upload/f_auto,q_auto/v1/portfolio/media/a.png",
          liveUrl: "http://rwspkd-zu.myshopify.com/",
          featured: false,
          active: true,
          order: 3,
        },
      },
      { id: "p2", data: { title: "Shopify Fashion Store Redesign", thumbnailUrl: "https://picsum.photos/seed/proj1/800/450" } },
    ],
    reviews: [
      { id: "r1", data: { name: "Dr Abbas", text: "Working with Shakil was great!\nHighly recommended.", service: "UnitedDent", rating: 5, verified: true, email: "abbas@clinic.test", approvedAt: "2026-04-01T00:00:00Z" } },
      { id: "r2", data: { name: "Dr Abbas", text: "Working with Shakil was great!\nHighly recommended.", rating: 5, approvedAt: "2026-03-01T00:00:00Z" } },
      { id: "r3", data: { name: "James Mitchell", text: "Sample.", email: "james@example.com" } },
    ],
    reviews_pending: [{ id: "rp1", data: { name: "Lee", text: "Nice work", role: "CEO", company: "Acme" } }],
    clients: [
      { id: "c1", data: { name: "Client One", email: "One@Client.test", username: "one", passwordHash: "x", passwordPlain: "secret", company: "One Co" } },
      { id: "c2", data: { name: "No Email" } },
    ],
    portal_invoices: [
      { id: "i1", data: { clientId: "c1", amount: 1200.5, status: "Paid", invoiceNumber: "INV-7", createdAt: "2026-02-01T00:00:00Z", updatedAt: "2026-02-10T00:00:00Z" } },
      { id: "i2", data: { clientId: "c1", amount: "300", status: "Unpaid", currency: "BDT", items: [{ description: "Hosting", quantity: 2, rate: 150 }] } },
      { id: "i3", data: { clientId: "c1", amount: 50, status: "Cancelled" } },
      { id: "i4", data: { clientId: "c2", amount: 10, status: "Unpaid" } },
    ],
    messages: [
      { id: "m1", data: { name: "Sender", email: "s@x.test", subject: "Hi", message: "Need a site", createdAt: "2026-05-01T00:00:00Z", replies: [{ text: "Sure", sentAt: "2026-05-02T00:00:00Z" }] } },
    ],
    messages_archived: [{ id: "m2", data: { name: "Old", email: "o@x.test", message: "Old one", archivedAt: "2026-01-01T00:00:00Z" } }],
    portfolio: [{ id: "contact", data: { linkedin: "https://linkedin.com/in/x", showLinkedin: true, twitter: "https://twitter.com/x", showTwitter: false } }],
    portal_tasks: [{ id: "t1", data: { title: "Task", projectId: "pp1" } }],
    rate_limits: [{ id: "rl", data: { n: 1 } }],
  };
}

describe("legacy import: pure helpers", () => {
  it("writes the brand in lowercase, but never inside a URL path", () => {
    expect(fixBrandCase("By ShakilXVS (SHAKILXVS, Shakilxvs) at Hey@ShakilXVS.com")).toBe("By shakilxvs (shakilxvs, shakilxvs) at Hey@shakilxvs.com");
    expect(fixBrandCase("https://res.cloudinary.com/x/image/upload/v1/ShakilXVS/a.png")).toBe("https://res.cloudinary.com/x/image/upload/v1/ShakilXVS/a.png");
    expect(fixBrandCase("ShakilXVSStudio stays")).toBe("ShakilXVSStudio stays");
    expect(cleanDump({ posts: [{ id: "p", data: { title: "ShakilXVS notes" } }] }, CLOUD).posts[0].data.title).toBe("shakilxvs notes");
  });

  it("rewrites the legacy cloud anywhere and strips transformations from paths", () => {
    expect(rewriteCloud("x https://res.cloudinary.com/dot2ulzin/image/upload/v1/a.png y", CLOUD)).toBe(
      "x https://res.cloudinary.com/shakilxvs/image/upload/v1/a.png y",
    );
    expect(cloudinaryPath("https://res.cloudinary.com/shakilxvs/image/upload/f_auto,q_auto/v12/a/b.png", CLOUD)).toBe("v12/a/b.png");
    expect(cloudinaryPath("https://picsum.photos/x", CLOUD)).toBeNull();
  });

  it("strips passwords at any depth", () => {
    const out = cleanDump({ clients: [{ id: "c", data: { a: 1, passwordHash: "h", nested: { password: "p", ok: true } } }] }, CLOUD);
    expect(out.clients[0].data).toEqual({ a: 1, nested: { ok: true } });
  });

  it("maps fields conservatively", () => {
    expect(clientFromTitle("LouLou – Undergarments Shopify Store")).toBe("LouLou");
    expect(clientFromTitle("Discover Bangladesh")).toBe("");
    expect(practiceFor({ category: "Marketing" })).toBe("growth-marketing");
    expect(practiceFor({ category: "Design", tags: ["Shopify"] })).toBe("commerce-engineering");
    expect(publicLiveUrl("https://shop.example.com")).toBe("https://shop.example.com");
    expect(publicLiveUrl("https://x.myshopify.com/")).toBeNull();
    expect(publicLiveUrl("http://insecure.test")).toBeNull();
    expect(toMinor("1,200.50")).toBe(120050);
    expect(legacyBlocksToMarkdown([{ type: "heading", level: 2, content: "H" }, { type: "paragraph", content: "P" }, { type: "bulletList", items: ["a", "b"] }])).toBe(
      "## H\n\nP\n\n- a\n- b",
    );
    expect(fillEmpty({ a: "", b: "x", c: [] }, { a: "1", b: "2", c: ["z"] }, ["a", "b", "c"])).toEqual({ a: "1", c: ["z"] });
    expect(canonical({ b: 1, a: { d: 2, c: 3 } })).toBe(canonical({ a: { c: 3, d: 2 }, b: 1 }));
  });
});

describe("legacy import: plan + apply on PGlite", () => {
  let db: Db;

  beforeAll(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    db = pg.db;
    await db.insert(siteSettings).values({ id: 1 });
    const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com" }).returning();
    await db.insert(roles).values({ userId: owner.id, role: "admin" });
    // A seeded project with the same slug: must be matched, never duplicated or overwritten.
    await db.insert(projects).values({
      slug: "loulou-undergarments-shopify-store",
      title: "LouLou – Undergarments Shopify Store",
      client: "LouLou",
      practice: "commerce-engineering",
      summary: "Seeded summary",
      status: "published",
    });
  });

  it("dry run writes nothing", async () => {
    const plan = await buildPlan(cleanDump(fixture(), CLOUD), { cloud: CLOUD });
    const report = await applyPlan(db, plan, { write: false, cloud: CLOUD });
    expect(report.tables.testimonials.insert).toBe(2);
    expect(report.tables.invoices.insert).toBe(3);
    expect(await db.select().from(testimonials)).toHaveLength(0);
    expect(await db.select().from(invoices)).toHaveLength(0);
    expect(report.diff.join("\n")).not.toMatch(/@/); // no emails in the diff
  });

  it("writes once, keeps words exactly, never duplicates on re-run", async () => {
    const plan = await buildPlan(cleanDump(fixture(), CLOUD), { cloud: CLOUD });
    const first = await applyPlan(db, plan, { write: true, cloud: CLOUD });
    expect(first.skipped.map((s) => s.reason)).toEqual(
      expect.arrayContaining(["legacy sample data", "duplicate of another review (same name and words)", "no email (clients need a billing email)"]),
    );

    // Projects: seeded row matched by slug; only empty fields filled; no outcome figures.
    const ps = await db.select().from(projects);
    expect(ps).toHaveLength(1);
    expect(ps[0].summary).toBe("Seeded summary");
    expect(ps[0].body).toContain("## What we did");
    expect(ps[0].body).not.toMatch(/40%/);
    expect(ps[0].liveUrl).toBeNull();
    expect(ps[0].image?.path).toBe("v1/portfolio/media/a.png");

    // Testimonials: exact words, private email kept private, pending ones stay drafts.
    const ts = await db.select().from(testimonials);
    const abbas = ts.find((t) => t.name === "Dr Abbas")!;
    expect(abbas.quote).toBe("Working with Shakil was great!\nHighly recommended.");
    expect(abbas.status).toBe("published");
    expect(abbas.project).toBe("UnitedDent");
    expect(abbas.company).toBe("");
    expect(ts.find((t) => t.name === "Lee")).toMatchObject({ status: "draft", role: "CEO", company: "Acme" });

    // Clients: no password anywhere; invoices mapped; paid one has an owner-recorded payment.
    const [client] = await db.select().from(clients);
    expect(client.email).toBe("one@client.test");
    const archived = await db.select().from(legacyRecords).where(eq(legacyRecords.collection, "clients"));
    expect(JSON.stringify(archived)).not.toMatch(/secret|passwordHash|passwordPlain/);
    const invs = await db.select().from(invoices);
    expect(invs.map((i) => [i.number, i.status]).sort()).toEqual([
      ["LEG-INV-7", "paid"],
      ["LEG-i2", "draft"],
      ["LEG-i3", "void"],
    ]);
    const paid = invs.find((i) => i.status === "paid")!;
    expect(paid.paidMinor).toBe(120050);
    const [pay] = await db.select().from(payments);
    expect(pay.amountMinor).toBe(120050);
    expect(pay.recordedBy).not.toBeNull();
    const bdt = invs.find((i) => i.number === "LEG-i2")!;
    expect(bdt.currency).toBe("BDT");
    expect((await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, bdt.id)))[0]).toMatchObject({ quantity: 200, unitMinor: 15000 });

    // Inquiries: replies become notes; archived messages stay archived.
    const inq = await db.select().from(inquiries);
    expect(inq.find((i) => i.ref === "LG-m1")).toMatchObject({ status: "contacted", message: "Hi\n\nNeed a site" });
    expect(inq.find((i) => i.ref === "LG-m2")?.archivedAt).not.toBeNull();
    expect(await db.select().from(inquiryNotes)).toHaveLength(1);

    // Socials filled only because none were set; hidden ones left out.
    const [s] = await db.select().from(siteSettings);
    expect(s.socials).toEqual([{ label: "LinkedIn", href: "https://linkedin.com/in/x" }]);

    // rate_limits are never archived.
    expect((await db.select().from(legacyRecords)).some((r) => r.collection === "rate_limits")).toBe(false);

    const again = await applyPlan(db, await buildPlan(cleanDump(fixture(), CLOUD), { cloud: CLOUD }), { write: true, cloud: CLOUD });
    for (const [table, c] of Object.entries(again.tables)) {
      expect([table, c.insert, c.update]).toEqual([table, 0, 0]);
    }
    expect(await db.select().from(invoices)).toHaveLength(3);
    expect(await db.select().from(testimonials)).toHaveLength(2);
  });
});
