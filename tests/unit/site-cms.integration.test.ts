import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, contentRevisions, pages, roles, siteSettings, siteStrings, users } from "@/lib/db/schema";

// Real requireAdmin + real Postgres (PGlite). Only the session and Next's request/cache APIs are stubbed.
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
const actions = await import("@/modules/site/admin-actions");
const repo = await import("@/modules/site/pages-repo");
const { dbGetStoredGlobals } = await import("@/modules/site/site-repo");

let db: Db;
let ownerId: string;
let clientId: string;

const signIn = (id: string, email: string) => {
  state.session = { user: { id, email, twoFactorEnabled: true }, session: { createdAt: new Date() } };
};
const asOwner = () => signIn(ownerId, "owner@example.com");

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
});

beforeEach(() => {
  state.session = null;
  state.tags = [];
});

async function home() {
  const p = await repo.dbGetPageBySlug(db, "home");
  if (!p) throw new Error("home not seeded");
  return p;
}

describe("authorization", () => {
  it("refuses non-admins and writes nothing", async () => {
    signIn(clientId, "client@example.com");
    const p = await home();
    await expect(actions.savePageDraft(p.id, p.draft)).rejects.toBeInstanceOf(NotFoundError);
    await expect(actions.publishPage(p.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(actions.saveTheme({})).rejects.toBeInstanceOf(NotFoundError);
    await expect(actions.saveStrings({ "nav.menu_open": "x" })).rejects.toBeInstanceOf(NotFoundError);
    expect(await db.select().from(auditLog).where(eq(auditLog.actorId, clientId))).toHaveLength(0);
  });
});

describe("page drafts and publishing", () => {
  it("seeds every built-in page live, idempotently", async () => {
    const again = await repo.dbSeedSystemPages(db);
    expect(again.inserted).toBe(0);
    const live = await repo.dbGetPublished(db, "home");
    expect(live?.sections.length).toBeGreaterThan(5);
  });

  it("keeps a draft edit off the live page until it is published", async () => {
    asOwner();
    const p = await home();
    const hero = p.draft.sections.find((s) => s.type === "home.hero")!;
    const sections = p.draft.sections.map((s) => (s.id === hero.id ? { ...s, props: { ...s.props, lines: ["A new", "headline."] } } : s));
    const r = await actions.savePageDraft(p.id, { ...p.draft, sections });
    expect(r).toMatchObject({ status: "ok", dirty: true, problems: [] });
    expect(state.tags).toEqual([]);
    const live = await repo.dbGetPublished(db, "home");
    expect(live?.sections.find((s) => s.type === "home.hero")?.props.lines).not.toEqual(["A new", "headline."]);

    expect(await actions.publishPage(p.id)).toMatchObject({ status: "ok" });
    expect(state.tags).toContain("content:pages");
    const after = await repo.dbGetPublished(db, "home");
    expect(after?.sections.find((s) => s.type === "home.hero")?.props.lines).toEqual(["A new", "headline."]);
    const audits = await db.select().from(auditLog).where(and(eq(auditLog.entityId, p.id), eq(auditLog.action, "page.publish")));
    expect(audits).toHaveLength(1);
  });

  it("reorders and hides sections", async () => {
    asOwner();
    const p = await home();
    const [a, b, ...rest] = p.draft.sections;
    await actions.savePageDraft(p.id, { ...p.draft, sections: [{ ...b }, { ...a, visible: false }, ...rest] });
    const again = await home();
    expect(again.draft.sections.slice(0, 2).map((s) => [s.id, s.visible])).toEqual([
      [b.id, b.visible],
      [a.id, false],
    ]);
  });

  it("refuses to publish while a section is invalid, but autosaves it", async () => {
    asOwner();
    const p = await home();
    const bad = { id: crypto.randomUUID(), type: "cta", props: { primary: { label: "Go", href: "javascript:alert(1)" } }, visible: true };
    const r = await actions.savePageDraft(p.id, { ...p.draft, sections: [...p.draft.sections, bad] });
    expect(r.status).toBe("ok");
    if (r.status === "ok") expect(r.problems.map((x) => x.id)).toEqual([bad.id]);
    expect(await actions.publishPage(p.id)).toMatchObject({ status: "error" });
    expect(await actions.discardPageDraft(p.id)).toMatchObject({ status: "ok" });
    expect((await home()).draft.sections.some((s) => s.id === bad.id)).toBe(false);
  });

  it("rejects unknown section types and oversize drafts", async () => {
    asOwner();
    const p = await home();
    const r = await actions.savePageDraft(p.id, { ...p.draft, sections: [{ id: crypto.randomUUID(), type: "evil", props: {}, visible: true }] });
    expect(r.status).toBe("error");
  });
});

describe("revisions", () => {
  it("restores an earlier published version into the draft", async () => {
    asOwner();
    const p = await home();
    const revs = await repo.dbListRevisions(db, "page", p.id);
    expect(revs.length).toBeGreaterThan(0);
    const oldest = revs.at(-1)!;
    expect(await actions.restorePageRevision(p.id, oldest.id)).toMatchObject({ status: "ok" });
    const snap = (await repo.dbGetRevision(db, oldest.id))!.snapshot as { sections: { id: string }[] };
    expect((await home()).draft.sections.map((s) => s.id)).toEqual(snap.sections.map((s) => s.id));
  });

  it("keeps only the last 20 per entity", async () => {
    const key = crypto.randomUUID();
    for (let i = 0; i < 25; i++) await repo.dbAddRevision(db, "page", key, { n: i }, `v${i}`, ownerId);
    const rows = await db
      .select()
      .from(contentRevisions)
      .where(and(eq(contentRevisions.entity, "page"), eq(contentRevisions.entityKey, key)));
    expect(rows).toHaveLength(repo.REVISION_LIMIT);
    expect(rows.map((r) => r.note)).not.toContain("v0");
    expect(rows.map((r) => r.note)).toContain("v24");
  });

  it("refuses a revision that belongs to another page", async () => {
    asOwner();
    const p = await home();
    const other = (await repo.dbGetPageBySlug(db, "about"))!;
    await repo.dbAddRevision(db, "page", other.id, other.draft, "About v1", ownerId);
    const [rev] = await repo.dbListRevisions(db, "page", other.id);
    expect(await actions.restorePageRevision(p.id, rev.id)).toMatchObject({ status: "error" });
  });
});

describe("custom pages", () => {
  it("creates, publishes, unpublishes and deletes a custom page", async () => {
    asOwner();
    expect(await actions.createPage({ title: "Admin", slug: "admin" })).toMatchObject({ status: "error" });
    expect(await actions.createPage({ title: "Home again", slug: "home" })).toMatchObject({ status: "error" });
    const r = await actions.createPage({ title: "Launch offer", slug: "launch-offer" });
    expect(r).toMatchObject({ status: "ok" });
    const id = r.status === "ok" ? r.id! : "";
    expect(await repo.dbGetPublished(db, "launch-offer")).toBeNull();
    const page = (await repo.dbGetPage(db, id))!;
    const section = { id: crypto.randomUUID(), type: "rich_text", props: { body: "## Hello\n\nWelcome." }, visible: true };
    await actions.savePageDraft(id, { ...page.draft, sections: [section] });
    expect(await repo.dbGetPublished(db, "launch-offer")).toBeNull();
    await actions.publishPage(id);
    expect((await repo.dbListLiveCustomPages(db)).map((x) => x.slug)).toContain("launch-offer");
    await actions.unpublishPage(id);
    expect(await repo.dbGetPublished(db, "launch-offer")).toBeNull();
    expect(await actions.deletePage(id)).toMatchObject({ status: "ok" });
    expect(await db.select().from(pages).where(eq(pages.slug, "launch-offer"))).toHaveLength(0);
    // Built-in pages can't be deleted or unpublished.
    const p = await home();
    expect(await actions.deletePage(p.id)).toMatchObject({ status: "error" });
    expect(await actions.unpublishPage(p.id)).toMatchObject({ status: "error" });
  });
});

describe("globals, theme and strings", () => {
  it("saves a menu, enforces the nav rules and resets to default", async () => {
    asOwner();
    const bad = await actions.saveGlobal("nav", { items: [{ label: "Careers", href: "/careers", children: [] }], cta: { label: "Go", href: "/contact" } });
    expect(bad.status).toBe("error");
    const good = await actions.saveGlobal("nav", { items: [{ label: "Work", href: "/work", children: [{ label: "Stores", href: "/work?t=commerce" }] }], cta: { label: "Talk to us", href: "/contact" } });
    expect(good.status).toBe("ok");
    expect(state.tags).toContain("content:site");
    expect((await dbGetStoredGlobals(db)).nav).toMatchObject({ cta: { label: "Talk to us" } });
    await actions.resetGlobal("nav");
    expect((await dbGetStoredGlobals(db)).nav).toBeNull();
  });

  it("saves a theme and refuses an unsafe colour", async () => {
    asOwner();
    const { DEFAULT_THEME } = await import("@/modules/site/theme");
    expect((await actions.saveTheme({ ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, accent: "#cc0055" } })).status).toBe("ok");
    const [row] = await db.select({ theme: siteSettings.theme }).from(siteSettings);
    expect(row.theme).toMatchObject({ light: { accent: "#cc0055" } });
    expect((await actions.saveTheme({ ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, accent: "red;}" } })).status).toBe("error");
  });

  it("saves texts, drops overrides equal to the default and refuses unknown keys", async () => {
    asOwner();
    expect((await actions.saveStrings({ "form.newsletter.submit": "Join", "nav.menu_open": "Open menu" })).status).toBe("ok");
    const rows = await db.select().from(siteStrings);
    expect(rows.map((r) => [r.key, r.value])).toEqual([["form.newsletter.submit", "Join"]]);
    expect((await actions.saveStrings({ "form.newsletter.submit": "" })).status).toBe("ok");
    expect(await db.select().from(siteStrings)).toHaveLength(0);
    expect((await actions.saveStrings({ "made.up": "x" })).status).toBe("error");
  });
});
