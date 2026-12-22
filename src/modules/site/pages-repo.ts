import { and, asc, desc, eq, inArray, notInArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { contentRevisions, pageSections, pages, type PageSnapshot, type SectionDoc, type SeoFields } from "@/lib/db/schema";
import { EMPTY_SEO, seedSnapshot, SYSTEM_PAGES } from "./seed-pages";

export type PageRow = typeof pages.$inferSelect;
export type PageDraft = { title: string; seo: SeoFields; sections: SectionDoc[] };
export type PageWithDraft = PageRow & { draft: PageDraft };

/** How many snapshots to keep per page or global. */
export const REVISION_LIMIT = 20;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The live snapshot for a slug: the snapshot, `null` when the page exists but is not live,
 * or `undefined` when there is no row (callers then use the seed).
 */
export async function dbGetPublished(db: Db, slug: string): Promise<PageSnapshot | null | undefined> {
  const [row] = await db
    .select({ status: pages.status, published: pages.published })
    .from(pages)
    .where(eq(pages.slug, slug))
    .limit(1);
  if (!row) return undefined;
  return row.status === "published" && row.published ? row.published : null;
}

/** Live custom pages (for the sitemap and static params). */
export async function dbListLiveCustomPages(db: Db): Promise<{ slug: string; noindex: boolean; publishedAt: Date | null }[]> {
  const rows = await db
    .select({ slug: pages.slug, published: pages.published, publishedAt: pages.publishedAt })
    .from(pages)
    .where(and(eq(pages.kind, "custom"), eq(pages.status, "published")));
  return rows.filter((r) => r.published).map((r) => ({ slug: r.slug, noindex: Boolean(r.published?.seo.noindex), publishedAt: r.publishedAt }));
}

export async function dbListPages(db: Db): Promise<PageRow[]> {
  return db.select().from(pages).orderBy(desc(pages.kind), asc(pages.sortOrder), asc(pages.title));
}

async function draftSections(db: Db, pageId: string): Promise<SectionDoc[]> {
  const rows = await db.select().from(pageSections).where(eq(pageSections.pageId, pageId)).orderBy(asc(pageSections.sortOrder));
  return rows.map((r) => ({ id: r.id, type: r.type, props: r.props, visible: r.visible }));
}

export async function dbGetPage(db: Db, id: string): Promise<PageWithDraft | null> {
  const [row] = await db.select().from(pages).where(eq(pages.id, id)).limit(1);
  if (!row) return null;
  return { ...row, draft: { title: row.title, seo: row.seo ?? EMPTY_SEO, sections: await draftSections(db, row.id) } };
}

export async function dbGetPageBySlug(db: Db, slug: string): Promise<PageWithDraft | null> {
  const [row] = await db.select({ id: pages.id }).from(pages).where(eq(pages.slug, slug)).limit(1);
  return row ? dbGetPage(db, row.id) : null;
}

/** Replaces a page's working copy (autosave). Returns whether it now differs from the live copy. */
export async function dbSaveDraft(db: Db, id: string, draft: PageDraft, actorId: string | null): Promise<{ dirty: boolean }> {
  const [row] = await db.select({ published: pages.published }).from(pages).where(eq(pages.id, id)).limit(1);
  const dirty = !row?.published || !same(row.published, draft);
  await db.transaction(async (tx) => {
    const keep = draft.sections.map((s) => s.id);
    await tx
      .delete(pageSections)
      .where(keep.length ? and(eq(pageSections.pageId, id), notInArray(pageSections.id, keep)) : eq(pageSections.pageId, id));
    for (const [i, s] of draft.sections.entries()) {
      await tx
        .insert(pageSections)
        .values({ id: s.id, pageId: id, sortOrder: i + 1, type: s.type, props: s.props, visible: s.visible })
        .onConflictDoUpdate({ target: pageSections.id, set: { sortOrder: i + 1, type: s.type, props: s.props, visible: s.visible } });
    }
    await tx.update(pages).set({ title: draft.title, seo: draft.seo, dirty, updatedBy: actorId }).where(eq(pages.id, id));
  });
  return { dirty };
}

/** Saves a snapshot and keeps only the newest REVISION_LIMIT for that entity. */
export async function dbAddRevision(db: Db, entity: string, entityKey: string, snapshot: unknown, note: string, actorId: string | null) {
  await db.insert(contentRevisions).values({ entity, entityKey, snapshot, note, createdBy: actorId });
  const rows = await db
    .select({ id: contentRevisions.id })
    .from(contentRevisions)
    .where(and(eq(contentRevisions.entity, entity), eq(contentRevisions.entityKey, entityKey)))
    .orderBy(desc(contentRevisions.createdAt), desc(contentRevisions.id));
  const old = rows.slice(REVISION_LIMIT).map((r) => r.id);
  if (old.length) await db.delete(contentRevisions).where(inArray(contentRevisions.id, old));
}

export async function dbListRevisions(db: Db, entity: string, entityKey: string) {
  return db
    .select({ id: contentRevisions.id, note: contentRevisions.note, createdAt: contentRevisions.createdAt, createdBy: contentRevisions.createdBy })
    .from(contentRevisions)
    .where(and(eq(contentRevisions.entity, entity), eq(contentRevisions.entityKey, entityKey)))
    .orderBy(desc(contentRevisions.createdAt))
    .limit(REVISION_LIMIT);
}

export async function dbGetRevision(db: Db, id: string) {
  const [row] = await db.select().from(contentRevisions).where(eq(contentRevisions.id, id)).limit(1);
  return row ?? null;
}

/** Makes the working copy live and keeps a revision of it. */
export async function dbPublishPage(db: Db, id: string, actorId: string | null): Promise<PageSnapshot | null> {
  const page = await dbGetPage(db, id);
  if (!page) return null;
  const snapshot: PageSnapshot = structuredClone(page.draft);
  await db
    .update(pages)
    .set({ published: snapshot, status: "published", publishedAt: new Date(), dirty: false, updatedBy: actorId })
    .where(eq(pages.id, id));
  await dbAddRevision(db, "page", id, snapshot, "Published", actorId);
  return snapshot;
}

/** Takes a custom page off the site (built-in pages cannot be unpublished). */
export async function dbUnpublishPage(db: Db, id: string, actorId: string | null) {
  await db
    .update(pages)
    .set({ status: "draft", published: null, dirty: true, updatedBy: actorId })
    .where(and(eq(pages.id, id), eq(pages.kind, "custom")));
}

/** Copies the live snapshot back into the working copy (discard unpublished edits). */
export async function dbDiscardDraft(db: Db, id: string, actorId: string | null): Promise<boolean> {
  const [row] = await db.select({ published: pages.published }).from(pages).where(eq(pages.id, id)).limit(1);
  if (!row?.published) return false;
  await dbSaveDraft(db, id, row.published, actorId);
  return true;
}

export async function dbCreatePage(
  db: Db,
  input: { slug: string; title: string; kind?: "custom" | "system"; sections?: SectionDoc[]; seo?: SeoFields },
  actorId: string | null,
): Promise<string> {
  const [row] = await db
    .insert(pages)
    .values({ slug: input.slug, title: input.title, kind: input.kind ?? "custom", seo: input.seo ?? EMPTY_SEO, dirty: true, updatedBy: actorId })
    .returning({ id: pages.id });
  if (input.sections?.length) await dbSaveDraft(db, row.id, { title: input.title, seo: input.seo ?? EMPTY_SEO, sections: input.sections }, actorId);
  return row.id;
}

export async function dbDeletePage(db: Db, id: string) {
  await db.delete(pages).where(and(eq(pages.id, id), eq(pages.kind, "custom")));
}

/**
 * Seeds the built-in pages with today's copy (draft + live snapshot). Existing pages are left
 * alone unless `force`, so admin edits survive a re-run.
 */
export async function dbSeedSystemPages(db: Db, opts: { force?: boolean } = {}): Promise<{ inserted: number; total: number }> {
  let inserted = 0;
  for (const [i, seed] of SYSTEM_PAGES.entries()) {
    const existing = await dbGetPageBySlug(db, seed.slug);
    if (existing && !opts.force) continue;
    const snap = seedSnapshot(seed);
    const sections = snap.sections.map((s) => ({ ...s, id: crypto.randomUUID() }));
    const doc: PageSnapshot = { ...snap, sections };
    let id = existing?.id;
    if (!id) {
      const [row] = await db
        .insert(pages)
        .values({ slug: seed.slug, kind: "system", title: seed.title, seo: doc.seo, sortOrder: i + 1 })
        .returning({ id: pages.id });
      id = row.id;
      inserted++;
    }
    await dbSaveDraft(db, id, doc, null);
    await db.update(pages).set({ published: doc, status: "published", publishedAt: new Date(), dirty: false }).where(eq(pages.id, id));
  }
  return { inserted, total: SYSTEM_PAGES.length };
}
