import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, projects, roles, services, users } from "@/lib/db/schema";
import { markdownToDoc, serializeDoc } from "@/lib/rich-text";
import type { PGlite } from "@electric-sql/pglite";

// drizzle/0019_content_models.sql (its data step) and the admin editors, against real Postgres
// (in-memory PGlite) with the public queries reading the database. Only the session and Next's
// request/cache APIs are stubbed.
const state = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  process.env.CONTENT_SOURCE = "db";
  return {
    session: null as null | { user: { id: string; email: string; twoFactorEnabled: boolean }; session: { createdAt: Date } },
    tags: [] as string[],
  };
});

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "vitest" }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({
  updateTag: (t: string) => void state.tags.push(t),
  revalidateTag: (t: string) => void state.tags.push(t),
  revalidatePath: () => {},
  unstable_cache: (fn: () => unknown) => fn,
}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => state.session } }) }));

const { setDb } = await import("@/lib/db");
const { seedContent } = await import("@/modules/content/seed");
const { PROJECTS } = await import("@/modules/projects/content");
const { projectToRow } = await import("@/modules/projects/repo");
const { isRetiredProject } = await import("@/modules/projects/retired");
const { getProject, listProjects } = await import("@/modules/projects");
const { getPractice } = await import("@/modules/services");
const { collectDocs } = await import("@/modules/assistant/docs");
const { default: sitemap } = await import("@/app/sitemap");
const { GET: llms } = await import("@/app/llms.txt/route");
const { saveProject } = await import("@/modules/projects/admin-actions");
const { saveService } = await import("@/modules/services/admin-actions");

const SQL = readFileSync(path.join(process.cwd(), "drizzle/0019_content_models.sql"), "utf8").split("--> statement-breakpoint");
/** The data step: the UPDATE at the end of the file. The ALTERs already ran in migratePglite. */
const HIDE = SQL.filter((s) => /UPDATE\s+"projects"/.test(s));

let db: Db;
let client: PGlite;
let ownerId: string;

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client); // 0019 runs here on an empty database: its UPDATE matches nothing.
  db = pg.db;
  client = pg.client;
  setDb(db);
});

/** Each case starts from an empty projects table (one PGlite boot for the whole file). */
async function emptyProjects() {
  await db.delete(projects);
}

/** The production table before 0019: every seeded project published. */
async function seedPublishedAsBefore() {
  await db.insert(projects).values(PROJECTS.map((p) => ({ ...projectToRow(p), status: "published" as const, publishedAt: new Date() })));
}

async function runHide() {
  expect(HIDE).toHaveLength(1);
  for (const stmt of HIDE) await client.exec(stmt);
}

const RETIRED = PROJECTS.filter(isRetiredProject).map((p) => p.slug).sort();

describe("0019 legacy store hide", () => {
  beforeEach(emptyProjects);

  it("archives the legacy store case studies and keeps every row", async () => {
    await seedPublishedAsBefore();
    await runHide();
    const rows = await db.select().from(projects);
    expect(rows).toHaveLength(PROJECTS.length); // nothing deleted
    expect(rows.filter((r) => r.status === "archived").map((r) => r.slug).sort()).toEqual(RETIRED);
    expect(RETIRED).toHaveLength(18);
    const published = rows.filter((r) => r.status === "published");
    expect(published.map((r) => r.slug)).toEqual(expect.arrayContaining(["waypoint-dentistry-website", "foolproofdoctor"]));
    expect(published.filter((r) => r.tags.includes("Concept"))).toHaveLength(6);
  });

  it("matches the TypeScript rule used by the seed", async () => {
    // Same rule in SQL and in src/modules/projects/retired.ts, including the edge cases.
    await seedPublishedAsBefore();
    await db.insert(projects).values([
      { slug: "concept-shop", title: "Concept Shopify Store", practice: "commerce-engineering", tags: ["concept"], status: "published" },
      { slug: "padded", title: "Padded Shopify Store  ", practice: "commerce-engineering", status: "published" },
      { slug: "lower", title: "lower shopify store", practice: "commerce-engineering", status: "published" },
    ]);
    await runHide();
    const rows = await db.select().from(projects);
    for (const r of rows) expect([r.slug, r.status === "archived"]).toEqual([r.slug, isRetiredProject(r)]);
  });

  it("is idempotent and never re-hides an owner's republish or touches drafts", async () => {
    await seedPublishedAsBefore();
    await runHide();
    const first = await db.select().from(projects);
    await runHide();
    const strip = (rows: typeof first) => rows.map((r) => ({ ...r, updatedAt: null })).sort((a, b) => a.slug.localeCompare(b.slug));
    expect(strip(await db.select().from(projects))).toEqual(strip(first));

    // A draft is left as a draft.
    await db.update(projects).set({ status: "draft" }).where(eq(projects.slug, RETIRED[0]));
    await runHide();
    expect((await db.select().from(projects).where(eq(projects.slug, RETIRED[0])))[0].status).toBe("draft");
  });

  it("keeps them out of /work, the case-study pages, the sitemap, llms.txt and the assistant index", async () => {
    await seedPublishedAsBefore();
    await runHide();

    const work = (await listProjects()).map((p) => p.slug);
    expect(work.length).toBe(PROJECTS.length - 18);
    for (const slug of RETIRED) {
      expect(work).not.toContain(slug);
      expect(await getProject(slug)).toBeNull();
    }

    const urls = (await sitemap()).map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/work/waypoint-dentistry-website"))).toBe(true);
    for (const slug of RETIRED) expect(urls.some((u) => u.endsWith(`/work/${slug}`))).toBe(false);

    const txt = await (await llms()).text();
    expect(txt).toContain("/work/waypoint-dentistry-website");
    expect(txt).not.toMatch(/Shopify Store/);
    for (const slug of RETIRED) expect(txt).not.toContain(`/work/${slug}`);

    const docs = await collectDocs();
    const projectDocs = docs.filter((d) => d.kind === "project").map((d) => d.url);
    expect(projectDocs).toContain("/work/waypoint-dentistry-website");
    for (const slug of RETIRED) expect(projectDocs).not.toContain(`/work/${slug}`);
    expect(docs.some((d) => d.title.endsWith("Shopify Store") || d.text.includes("Shopify Store"))).toBe(false);
  });
});

describe("seed on a fresh database", () => {
  beforeEach(emptyProjects);

  it("inserts the retired entries archived, so they never go public", async () => {
    await seedContent(db);
    const rows = await db.select().from(projects);
    expect(rows).toHaveLength(PROJECTS.length);
    expect(rows.filter((r) => r.status === "archived").map((r) => r.slug).sort()).toEqual(RETIRED);
    expect((await listProjects()).some((p) => RETIRED.includes(p.slug))).toBe(false);
  });

  it("leaves an owner's republish alone on a re-run", async () => {
    await seedContent(db);
    await db.update(projects).set({ status: "published" }).where(eq(projects.slug, RETIRED[0]));
    await seedContent(db);
    expect((await db.select().from(projects).where(eq(projects.slug, RETIRED[0])))[0].status).toBe("published");
  });
});

describe("admin editors save the new fields", () => {
  const IDLE = { status: "idle" } as const;
  const form = (fields: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    return fd;
  };
  const img = { path: "v1/portfolio/shot.png", alt: "Booking screen", width: 1600, height: 1000 };

  beforeAll(async () => {
    await emptyProjects();
    await seedContent(db);
    const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
    ownerId = owner.id;
    await db.insert(roles).values({ userId: ownerId, role: "admin" });
    state.session = { user: { id: ownerId, email: "owner@example.com", twoFactorEnabled: true }, session: { createdAt: new Date() } };
  });

  it("saves a project's role, challenges, solutions, gallery, repo, state and related services, audited", async () => {
    const res = await saveProject(
      IDLE,
      form({
        title: "Clinic booking",
        slug: "clinic-booking",
        practice: "websites-platforms",
        client: "",
        industry: "Healthcare",
        summary: "Online booking for a clinic.",
        body: "",
        liveUrl: "",
        intent: "publish",
        image: JSON.stringify(img),
        role: "Design and build",
        challenges: "Bookings came in by phone.\n\nNo-shows were high.",
        solutions: "An online booking flow with reminders.",
        gallery: JSON.stringify([img]),
        repoUrl: "https://github.com/example/clinic",
        projectState: "live",
        relatedServices: "ai-automation,growth-marketing",
      }),
    );
    expect(res.status).toBe("ok");
    const [row] = await db.select().from(projects).where(eq(projects.slug, "clinic-booking"));
    expect(row).toMatchObject({
      status: "published",
      role: "Design and build",
      repoUrl: "https://github.com/example/clinic",
      projectState: "live",
      relatedServices: ["ai-automation", "growth-marketing"],
      gallery: [img],
    });
    const [a] = await db.select().from(auditLog).where(eq(auditLog.entityId, row.id));
    expect(a).toMatchObject({ action: "project.create", entity: "project", actorId: ownerId });
    expect(JSON.stringify(a.diff)).toContain("repoUrl");

    const p = await getProject("clinic-booking");
    expect(p).toMatchObject({
      role: "Design and build",
      // Saved as the sanitized rich-text document (the form may send markdown or a document).
      challenges: serializeDoc(markdownToDoc("Bookings came in by phone.\n\nNo-shows were high.")),
      solutions: serializeDoc(markdownToDoc("An online booking flow with reminders.")),
      gallery: [img],
      repoUrl: "https://github.com/example/clinic",
      projectState: "live",
      relatedServices: ["ai-automation", "growth-marketing"],
    });
  });

  it("refuses an http repository link", async () => {
    const res = await saveProject(IDLE, form({ title: "Insecure", practice: "websites-platforms", client: "", industry: "", summary: "", body: "", liveUrl: "", repoUrl: "http://example.com/repo" }));
    expect(res).toMatchObject({ status: "error", fieldErrors: { repoUrl: expect.any(String) } });
    expect(await db.select().from(projects).where(eq(projects.title, "Insecure"))).toHaveLength(0);
  });

  it("saves a service's category, image, FAQs and related projects, audited", async () => {
    const [svc] = await db.select().from(services).where(eq(services.slug, "websites-platforms"));
    const res = await saveService(
      IDLE,
      form({
        id: svc.id,
        intent: "save",
        name: svc.name,
        slug: svc.slug,
        pastel: String(svc.pastel),
        short: svc.short,
        headline: svc.headline,
        lead: svc.lead,
        includes: JSON.stringify(svc.includes),
        deliverables: svc.deliverables.join("\n"),
        tools: svc.tools.join("\n"),
        serviceTypes: svc.serviceTypes.join("\n"),
        category: "Build",
        image: JSON.stringify(img),
        faqs: JSON.stringify([{ title: "Do you host it?", text: "Yes, on your own account." }]),
        relatedProjects: "clinic-booking,waypoint-dentistry-website",
      }),
    );
    expect(res.status).toBe("ok");
    const [row] = await db.select().from(services).where(eq(services.id, svc.id));
    expect(row).toMatchObject({ category: "Build", image: img, faqs: [{ q: "Do you host it?", a: "Yes, on your own account." }], relatedProjects: ["clinic-booking", "waypoint-dentistry-website"] });
    const audits = await db.select().from(auditLog).where(eq(auditLog.entityId, svc.id));
    expect(audits.some((a) => a.action === "service.update")).toBe(true);

    expect(await getPractice("websites-platforms")).toMatchObject({
      category: "Build",
      image: img,
      faqs: [{ q: "Do you host it?", a: "Yes, on your own account." }],
      relatedProjects: ["clinic-booking", "waypoint-dentistry-website"],
    });
  });
});
