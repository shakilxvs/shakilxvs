import { readdirSync, readFileSync } from "node:fs";
import { and, asc, eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, contentRevisions, pageSections, pages, roles, siteDrafts, siteSettings, siteStrings, users } from "@/lib/db/schema";

// The site editor's writes against real Postgres (PGlite) and the real requireAdmin; only the
// session and Next's request/cache APIs are stubbed (as in site-cms.integration.test.ts).
const state = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  return {
    session: null as null | { user: { id: string; email: string; twoFactorEnabled: boolean }; session: { createdAt: Date } },
    tags: [] as string[],
  };
});
class NotFoundError extends Error {}
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "vitest" }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new NotFoundError("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({
  updateTag: (t: string) => void state.tags.push(t),
  revalidateTag: (t: string) => void state.tags.push(t),
  revalidatePath: () => undefined,
  unstable_cache: (fn: () => unknown) => fn,
}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => state.session } }) }));

const { setDb } = await import("@/lib/db");
const editor = await import("@/modules/site/editor-actions");
const pageActions = await import("@/modules/site/admin-actions");
const repo = await import("@/modules/site/pages-repo");
const site = await import("@/modules/site/site-repo");
const { editableGlobal } = await import("@/modules/site/globals");
const { DEFAULT_THEME } = await import("@/modules/site/theme");

let db: Db;
let ownerId: string;
let clientId: string;
const asOwner = () => {
  state.session = { user: { id: ownerId, email: "owner@example.com", twoFactorEnabled: true }, session: { createdAt: new Date() } };
};

/** Everything that holds published content, in a stable order. */
async function contentSnapshot() {
  const [settings, strings, pageRows, sections] = await Promise.all([
    db.select().from(siteSettings),
    db.select({ key: siteStrings.key, value: siteStrings.value }).from(siteStrings).orderBy(asc(siteStrings.key)),
    db.select({ id: pages.id, slug: pages.slug, status: pages.status, published: pages.published, dirty: pages.dirty }).from(pages).orderBy(asc(pages.slug)),
    db.select({ id: pageSections.id, type: pageSections.type, props: pageSections.props, visible: pageSections.visible }).from(pageSections).orderBy(asc(pageSections.id)),
  ]);
  return JSON.stringify({ settings: settings.map((r) => ({ ...r, updatedAt: null })), strings, pageRows, sections });
}

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  setDb(db);
  const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  const [client] = await db.insert(users).values({ name: "Client", email: "client@example.com", twoFactorEnabled: true }).returning();
  ownerId = owner.id;
  clientId = client.id;
  await db.insert(roles).values([
    { userId: ownerId, role: "admin" },
    { userId: clientId, role: "client" },
  ]);
  await repo.dbSeedSystemPages(db);
  // Content the owner already made with the old screens.
  await site.dbSaveGlobal(db, "nav", { ...(editableGlobal("nav", null) as object), cta: { label: "Say hello", href: "/contact" } }, ownerId);
  await site.dbSaveStrings(db, { "nav.menu_open": "Open the menu" }, ownerId);
});

beforeEach(() => {
  state.session = null;
  state.tags = [];
});

const homePage = async () => (await repo.dbGetPageBySlug(db, "home"))!;

describe("migration 0021 (site drafts)", () => {
  const file = readdirSync("drizzle").find((f) => /^\d{4}_site_drafts\.sql$/.test(f))!;
  const text = readFileSync(`drizzle/${file}`, "utf8");

  it("only adds a table: no existing row is read, changed or removed", () => {
    expect(text).toMatch(/CREATE TABLE IF NOT EXISTS "site_drafts"/);
    const statements = text.replace(/^--.*$/gm, "").replace(/ON (DELETE|UPDATE) [a-z ]+action|ON DELETE set null/gi, "");
    expect(statements).not.toMatch(/\b(DROP|DELETE|UPDATE|TRUNCATE|RENAME|INSERT)\b/i);
    expect(text.match(/ALTER TABLE/g)).toHaveLength(1);
    expect(text).toMatch(/ALTER TABLE "site_drafts"/);
  });

  it("is idempotent and leaves existing content exactly as it was", async () => {
    const before = await contentSnapshot();
    for (const st of text.split("--> statement-breakpoint")) await db.execute(sql.raw(st));
    expect(await contentSnapshot()).toBe(before);
  });
});

describe("site editor actions", () => {
  it("refuse non-admins and write nothing", async () => {
    state.session = { user: { id: clientId, email: "client@example.com", twoFactorEnabled: true }, session: { createdAt: new Date() } };
    await expect(editor.saveSiteDraft("theme", DEFAULT_THEME)).rejects.toBeInstanceOf(NotFoundError);
    await expect(editor.publishEditor(null)).rejects.toBeInstanceOf(NotFoundError);
    await expect(editor.restoreToDraft("00000000-0000-4000-8000-000000000000", null)).rejects.toBeInstanceOf(NotFoundError);
    expect(await db.select().from(siteDrafts)).toHaveLength(0);
  });

  it("publishing with nothing new changes nothing", async () => {
    asOwner();
    const before = await contentSnapshot();
    const r = await editor.publishEditor((await homePage()).id);
    expect(r).toMatchObject({ status: "ok", message: "Nothing new to publish.", published: [] });
    expect(await contentSnapshot()).toBe(before);
  });

  it("keeps site-wide drafts off the live site until Publish", async () => {
    asOwner();
    const before = await contentSnapshot();
    const nav = { ...(editableGlobal("nav", (await site.dbGetStoredGlobals(db)).nav) as Record<string, unknown>), cta: { label: "Draft button", href: "/contact" } };
    const theme = { ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, accent: "#123456" } };
    expect(await editor.saveSiteDraft("nav", nav)).toMatchObject({ status: "ok" });
    expect(await editor.saveSiteDraft("theme", theme)).toMatchObject({ status: "ok" });
    expect(await editor.saveSiteDraft("strings", { "nav.menu_close": "Close the menu" })).toMatchObject({ status: "ok" });
    expect(await editor.saveSiteDraft("theme", { ...theme, light: { ...theme.light, ink: "nope" } })).toMatchObject({ status: "error" });
    expect(await editor.saveSiteDraft("nope", {})).toMatchObject({ status: "error" });
    expect(state.tags).toEqual([]);
    expect(await contentSnapshot()).toBe(before);
    expect(Object.keys(await site.dbGetSiteDrafts(db)).sort()).toEqual(["nav", "strings", "theme"]);

    const r = await editor.publishEditor(null);
    expect(r).toMatchObject({ status: "ok", message: "Published. Your changes are live." });
    expect(state.tags).toEqual(expect.arrayContaining(["content:pages", "content:site"]));
    const live = await site.dbGetStoredGlobals(db);
    expect(live.nav).toMatchObject({ cta: { label: "Draft button" } });
    expect(live.theme).toMatchObject({ light: { accent: "#123456" } });
    // The strings draft is the whole override map: the old override it no longer lists is cleared.
    expect(await site.dbGetStringOverrides(db)).toEqual({ "nav.menu_close": "Close the menu" });
    expect(await site.dbGetSiteDrafts(db)).toEqual({});
    const revs = await db.select().from(contentRevisions).where(and(eq(contentRevisions.entity, "site"), eq(contentRevisions.note, "Published")));
    expect(revs.map((x) => x.entityKey).sort()).toEqual(["nav", "strings", "theme"]);
    expect(await db.select().from(auditLog).where(eq(auditLog.action, "site.theme.publish"))).toHaveLength(1);
  });

  it("publishes the page draft with the site drafts, and blocks on field problems", async () => {
    asOwner();
    const p = await homePage();
    const hero = p.draft.sections.find((s) => s.type === "home.hero")!;
    const edited = p.draft.sections.map((s) => (s.id === hero.id ? { ...s, props: { ...s.props, lines: ["Edited", "in the editor."] } } : s));
    expect(await pageActions.savePageDraft(p.id, { ...p.draft, sections: edited })).toMatchObject({ status: "ok", dirty: true });
    expect((await repo.dbGetPublished(db, "home"))?.sections.find((s) => s.type === "home.hero")?.props.lines).not.toEqual(["Edited", "in the editor."]);
    expect(await editor.publishEditor(p.id)).toMatchObject({ status: "ok", published: [p.draft.title] });
    expect((await repo.dbGetPublished(db, "home"))?.sections.find((s) => s.type === "home.hero")?.props.lines).toEqual(["Edited", "in the editor."]);

    const bad = { id: crypto.randomUUID(), type: "cta", props: { primary: { label: "Go", href: "javascript:alert(1)" } }, visible: true };
    await pageActions.savePageDraft(p.id, { ...p.draft, sections: [...edited, bad] });
    const blocked = await editor.publishEditor(p.id);
    expect(blocked).toMatchObject({ status: "error" });
    expect(blocked.status === "error" && blocked.problems?.map((x) => x.id)).toEqual([bad.id]);
    expect((await repo.dbGetPublished(db, "home"))?.sections.find((s) => s.type === "home.hero")?.props.lines).toEqual(["Edited", "in the editor."]);
    await pageActions.discardPageDraft(p.id);
  });

  it("restores a version into the draft, never straight onto the site", async () => {
    asOwner();
    const [rev] = await db
      .select()
      .from(contentRevisions)
      .where(and(eq(contentRevisions.entity, "site"), eq(contentRevisions.entityKey, "theme")));
    const before = await contentSnapshot();
    const r = await editor.restoreToDraft(rev.id, null);
    expect(r).toMatchObject({ status: "ok", area: { key: "theme" } });
    expect(await contentSnapshot()).toBe(before);
    expect(Object.keys(await site.dbGetSiteDrafts(db))).toEqual(["theme"]);

    const navRev = (await db.select().from(contentRevisions).where(and(eq(contentRevisions.entity, "site"), eq(contentRevisions.entityKey, "nav"))))[0];
    const n = await editor.restoreToDraft(navRev.id, null);
    // Globals come back in the editor's shape (what the fields edit).
    expect(n).toMatchObject({ status: "ok", area: { key: "nav", value: { cta: { label: "Draft button" } } } });

    const p = await homePage();
    const pageRev = (await repo.dbListRevisions(db, "page", p.id))[0];
    expect(await editor.restoreToDraft(pageRev.id, "00000000-0000-4000-8000-000000000000")).toMatchObject({ status: "error" });
    expect(await editor.restoreToDraft(pageRev.id, p.id)).toMatchObject({ status: "ok" });

    expect(await editor.discardSiteDrafts(["theme", "nav", "bogus"])).toMatchObject({ status: "ok" });
    expect(await site.dbGetSiteDrafts(db)).toEqual({});
    expect(await contentSnapshot()).not.toBe(""); // still readable after the discard
  });
});
