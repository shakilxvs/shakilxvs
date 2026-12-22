"use server";

import { z } from "zod";
import type { PageSnapshot } from "@/lib/db/schema";
import { requireAdmin, type AdminContext } from "@/modules/admin/context";
import { revalidateContent } from "@/modules/admin/revalidate";
import { auditAdmin } from "@/modules/admin/write";
import { CONTENT_TAGS } from "@/modules/content/source";
import { draftSchema, normaliseSections, sectionProblems } from "./admin-schema";
import { DRAFT_KEYS, DRAFT_LABELS, isDraftKey, parseDraft, type DraftKey } from "./drafts";
import { editableGlobal, GLOBAL_KEYS, parseGlobal, type GlobalKey } from "./globals";
import { dbAddRevision, dbGetPage, dbGetRevision, dbPublishPage, dbSaveDraft } from "./pages-repo";
import { dbDeleteSiteDrafts, dbGetSiteDrafts, dbReplaceStrings, dbSaveGlobal, dbSaveSiteDraft } from "./site-repo";
import { themeSchema } from "./theme";

/**
 * The visual site editor's writes. Every action: admin + TOTP (requireAdmin), validation and an
 * audit row. Autosaves never touch the public cache; only Publish revalidates.
 */

const uuid = z.uuid();
const isUuid = (v: unknown): v is string => uuid.safeParse(v).success;
const isGlobal = (k: DraftKey): k is GlobalKey => (GLOBAL_KEYS as readonly string[]).includes(k);

export type SiteDraftResult =
  | { status: "ok"; savedAt: string }
  | { status: "error"; message: string; errors?: { path: string; message: string }[] };

/** Autosave of one site-wide area (header menu, footer, theme, texts…). Never public. */
export async function saveSiteDraft(key: string, input: unknown): Promise<SiteDraftResult> {
  const ctx = await requireAdmin("/admin/editor");
  if (!isDraftKey(key)) return { status: "error", message: "Unknown area." };
  const r = parseDraft(key, input);
  if (!r.ok) return { status: "error", message: r.errors[0]?.message ?? "Some fields need a look.", errors: r.errors };
  await dbSaveSiteDraft(ctx.db, key, r.value, ctx.actorId);
  await auditAdmin(ctx, `site.${key}.draft`, "site_settings", key);
  return { status: "ok", savedAt: new Date().toISOString() };
}

/** Re-checks a stored draft in its live shape before it goes live. */
function validLive(key: DraftKey, value: unknown): { ok: true; value: unknown } | { ok: false } {
  if (key === "theme") {
    const r = themeSchema.safeParse(value);
    return r.success ? { ok: true, value: r.data } : { ok: false };
  }
  if (key === "strings") return parseDraft("strings", value);
  const r = parseGlobal(key, editableGlobal(key, value));
  return r.ok ? r : { ok: false };
}

async function publishSiteDrafts(ctx: AdminContext): Promise<{ published: DraftKey[]; skipped: DraftKey[] }> {
  const drafts = await dbGetSiteDrafts(ctx.db);
  const published: DraftKey[] = [];
  const skipped: DraftKey[] = [];
  for (const key of DRAFT_KEYS) {
    if (!(key in drafts)) continue;
    const r = validLive(key, drafts[key]);
    if (!r.ok) {
      skipped.push(key);
      continue;
    }
    if (key === "strings") await dbReplaceStrings(ctx.db, r.value as Record<string, string>, ctx.actorId);
    else await dbSaveGlobal(ctx.db, key, r.value, ctx.actorId);
    await dbAddRevision(ctx.db, "site", key, r.value, "Published", ctx.actorId);
    await auditAdmin(ctx, `site.${key}.publish`, "site_settings", key);
    published.push(key);
  }
  await dbDeleteSiteDrafts(ctx.db, published);
  return { published, skipped };
}

export type PublishResult =
  | { status: "ok"; message: string; published: string[] }
  | { status: "error"; message: string; problems?: { id: string; errors: { path: string; message: string }[] }[] };

/**
 * One Publish for everything the editor shows: this page's draft (when it changed or was never
 * live) and every site-wide draft. A page with field problems blocks the whole publish.
 */
export async function publishEditor(pageId: string | null): Promise<PublishResult> {
  const ctx = await requireAdmin("/admin/editor");
  const done: string[] = [];
  if (pageId !== null) {
    if (!isUuid(pageId)) return { status: "error", message: "Unknown page." };
    const page = await dbGetPage(ctx.db, pageId);
    if (!page) return { status: "error", message: "This page no longer exists." };
    if (page.dirty || page.status !== "published") {
      const sections = normaliseSections(page.draft.sections);
      if (!sections) {
        const problems = sectionProblems(page.draft.sections);
        const n = problems.length;
        return { status: "error", message: `${n} section${n === 1 ? "" : "s"} need a look before publishing.`, problems };
      }
      await dbSaveDraft(ctx.db, pageId, { ...page.draft, sections }, ctx.actorId);
      await dbPublishPage(ctx.db, pageId, ctx.actorId);
      await auditAdmin(ctx, "page.publish", "page", pageId, { slug: page.slug, sections: sections.length });
      done.push(page.draft.title);
    }
  }
  const site = await publishSiteDrafts(ctx);
  done.push(...site.published.map((k) => DRAFT_LABELS[k]));
  revalidateContent(CONTENT_TAGS.pages, CONTENT_TAGS.site);
  if (site.skipped.length) {
    return { status: "error", message: `${site.skipped.map((k) => DRAFT_LABELS[k]).join(", ")} could not be published. Check those fields.` };
  }
  return { status: "ok", message: done.length ? "Published. Your changes are live." : "Nothing new to publish.", published: done };
}

/** Throws away every unpublished site-wide change (the page draft has its own discard). */
export async function discardSiteDrafts(keys: string[]): Promise<{ status: "ok" | "error"; message: string }> {
  const ctx = await requireAdmin("/admin/editor");
  const valid = keys.filter(isDraftKey);
  const drafts = await dbGetSiteDrafts(ctx.db);
  for (const k of valid) if (k in drafts) await dbAddRevision(ctx.db, "site", k, drafts[k], "Before discard", ctx.actorId);
  await dbDeleteSiteDrafts(ctx.db, valid);
  await auditAdmin(ctx, "site.drafts.discard", "site_settings", valid.join(",") || "-");
  return { status: "ok", message: "Unpublished changes discarded." };
}

export type RestoreResult =
  | { status: "ok"; message: string; page?: PageSnapshot; area?: { key: DraftKey; value: unknown } }
  | { status: "error"; message: string };

/**
 * Puts a saved version back into the draft (never straight onto the site): a page revision
 * becomes the page's draft, a site revision becomes that area's draft. Publish makes it live.
 */
export async function restoreToDraft(revisionId: string, pageId: string | null): Promise<RestoreResult> {
  const ctx = await requireAdmin("/admin/editor");
  if (!isUuid(revisionId)) return { status: "error", message: "Unknown version." };
  const rev = await dbGetRevision(ctx.db, revisionId);
  if (!rev) return { status: "error", message: "Unknown version." };
  if (rev.entity === "page") {
    if (!pageId || rev.entityKey !== pageId) return { status: "error", message: "That version belongs to another page." };
    const page = await dbGetPage(ctx.db, pageId);
    const parsed = draftSchema.safeParse(rev.snapshot);
    if (!page || !parsed.success) return { status: "error", message: "This version can't be restored (its sections no longer exist)." };
    await dbAddRevision(ctx.db, "page", pageId, page.draft, "Before restore", ctx.actorId);
    await dbSaveDraft(ctx.db, pageId, parsed.data as PageSnapshot, ctx.actorId);
    await auditAdmin(ctx, "page.restore", "page", pageId, { revision: revisionId });
    return { status: "ok", message: "Version restored to the draft. Publish to make it live.", page: parsed.data as PageSnapshot };
  }
  if (rev.entity === "site" && isDraftKey(rev.entityKey)) {
    const key = rev.entityKey;
    const r = validLive(key, rev.snapshot);
    if (!r.ok) return { status: "error", message: "This version can't be restored." };
    await dbSaveSiteDraft(ctx.db, key, r.value, ctx.actorId);
    await auditAdmin(ctx, `site.${key}.restore`, "site_settings", key, { revision: revisionId });
    return {
      status: "ok",
      message: `${DRAFT_LABELS[key]} restored to the draft. Publish to make it live.`,
      area: { key, value: isGlobal(key) ? editableGlobal(key, r.value) : r.value },
    };
  }
  return { status: "error", message: "Unknown version." };
}
