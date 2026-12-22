"use server";

import { z } from "zod";
import type { PageSnapshot } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, ok, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes } from "@/modules/admin/write";
import { CONTENT_TAGS } from "@/modules/content/source";
import { draftSchema, newPageSchema, normaliseSections, sectionProblems, type SectionProblem } from "./admin-schema";
import { GLOBAL_KEYS, parseGlobal, type GlobalKey } from "./globals";
import {
  dbAddRevision,
  dbCreatePage,
  dbDeletePage,
  dbDiscardDraft,
  dbGetPage,
  dbGetRevision,
  dbPublishPage,
  dbSaveDraft,
  dbUnpublishPage,
} from "./pages-repo";
import { dbGetStoredGlobals, dbGetStringOverrides, dbSaveGlobal, dbSaveStrings } from "./site-repo";
import { slugProblem } from "./slugs";
import { isStringKey, STRING_DEFS, stringValueOk } from "./strings";
import { themeSchema } from "./theme";

/**
 * Site CMS writes (Phase 5c). Every action: admin + TOTP (requireAdmin), Zod validation, an
 * audit row, and a cache refresh when something public changed. Drafts never touch the cache.
 */

const id = z.uuid();
const isUuid = (v: unknown): v is string => id.safeParse(v).success;

export type DraftSaveResult =
  | { status: "ok"; dirty: boolean; problems: SectionProblem[]; savedAt: string }
  | { status: "error"; message: string };

/** Autosave: replaces the page's working copy. Never visible to the public. */
export async function savePageDraft(pageId: string, input: unknown): Promise<DraftSaveResult> {
  const ctx = await requireAdmin("/admin/pages");
  if (!isUuid(pageId)) return { status: "error", message: "Unknown page." };
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "This draft can't be saved." };
  const page = await dbGetPage(ctx.db, pageId);
  if (!page) return { status: "error", message: "This page no longer exists." };
  const draft = parsed.data;
  const { dirty } = await dbSaveDraft(ctx.db, pageId, draft, ctx.actorId);
  await auditAdmin(ctx, "page.draft", "page", pageId, {
    ...changes({ title: page.draft.title, sections: page.draft.sections.length }, { title: draft.title, sections: draft.sections.length }),
  });
  return { status: "ok", dirty, problems: sectionProblems(draft.sections), savedAt: new Date().toISOString() };
}

/** Makes the working copy live. Refuses while any section has field problems. */
export async function publishPage(pageId: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/pages");
  if (!isUuid(pageId)) return fail("Unknown page.");
  const page = await dbGetPage(ctx.db, pageId);
  if (!page) return fail("This page no longer exists.");
  const sections = normaliseSections(page.draft.sections);
  if (!sections) {
    const n = sectionProblems(page.draft.sections).length;
    return fail(`${n} section${n === 1 ? "" : "s"} need a look before publishing.`);
  }
  await dbSaveDraft(ctx.db, pageId, { ...page.draft, sections }, ctx.actorId);
  await dbPublishPage(ctx.db, pageId, ctx.actorId);
  await auditAdmin(ctx, "page.publish", "page", pageId, { slug: page.slug, sections: sections.length });
  revalidateContent(CONTENT_TAGS.pages);
  return ok("Published. The page is live.");
}

/** Throws away unpublished edits (the working copy goes back to the live page). */
export async function discardPageDraft(pageId: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/pages");
  if (!isUuid(pageId)) return fail("Unknown page.");
  const page = await dbGetPage(ctx.db, pageId);
  if (!page) return fail("This page no longer exists.");
  await dbAddRevision(ctx.db, "page", pageId, page.draft, "Before discard", ctx.actorId);
  if (!(await dbDiscardDraft(ctx.db, pageId, ctx.actorId))) return fail("This page has never been published.");
  await auditAdmin(ctx, "page.discard", "page", pageId, { slug: page.slug });
  return ok("Unpublished changes discarded.");
}

/** Takes a custom page off the site. Built-in pages always stay live. */
export async function unpublishPage(pageId: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/pages");
  if (!isUuid(pageId)) return fail("Unknown page.");
  const page = await dbGetPage(ctx.db, pageId);
  if (!page) return fail("This page no longer exists.");
  if (page.kind !== "custom") return fail("Built-in pages stay live. Hide sections instead.");
  await dbUnpublishPage(ctx.db, pageId, ctx.actorId);
  await auditAdmin(ctx, "page.unpublish", "page", pageId, { slug: page.slug });
  revalidateContent(CONTENT_TAGS.pages);
  return ok("Unpublished. The page is off the site.");
}

/** Copies a revision into the working copy (publish to make it live). */
export async function restorePageRevision(pageId: string, revisionId: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/pages");
  if (!isUuid(pageId) || !isUuid(revisionId)) return fail("Unknown revision.");
  const [page, rev] = await Promise.all([dbGetPage(ctx.db, pageId), dbGetRevision(ctx.db, revisionId)]);
  if (!page || !rev || rev.entity !== "page" || rev.entityKey !== pageId) return fail("Unknown revision.");
  const parsed = draftSchema.safeParse(rev.snapshot);
  if (!parsed.success) return fail("This revision can't be restored (its sections no longer exist).");
  await dbAddRevision(ctx.db, "page", pageId, page.draft, "Before restore", ctx.actorId);
  await dbSaveDraft(ctx.db, pageId, parsed.data as PageSnapshot, ctx.actorId);
  await auditAdmin(ctx, "page.restore", "page", pageId, { revision: revisionId });
  return ok("Revision restored to the draft. Publish to make it live.");
}

export async function createPage(input: unknown): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/pages");
  const parsed = newPageSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the fields.");
  const problem = slugProblem(parsed.data.slug);
  if (problem) return fail(problem, { slug: problem });
  try {
    const pageId = await dbCreatePage(ctx.db, { slug: parsed.data.slug, title: parsed.data.title }, ctx.actorId);
    await auditAdmin(ctx, "page.create", "page", pageId, { slug: parsed.data.slug, title: parsed.data.title });
    return ok("Page created.", { id: pageId, redirectTo: `/admin/editor?page=${encodeURIComponent(parsed.data.slug)}` });
  } catch (err) {
    const e = err as { code?: string; cause?: { code?: string } };
    if (e?.code === "23505" || e?.cause?.code === "23505") return fail("Another page already uses that address.", { slug: "Taken." });
    throw err;
  }
}

export async function deletePage(pageId: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/pages");
  if (!isUuid(pageId)) return fail("Unknown page.");
  const page = await dbGetPage(ctx.db, pageId);
  if (!page) return fail("This page no longer exists.");
  if (page.kind !== "custom") return fail("Built-in pages can't be deleted.");
  await dbAddRevision(ctx.db, "page", pageId, page.draft, `Deleted /${page.slug}`, ctx.actorId);
  await dbDeletePage(ctx.db, pageId);
  await auditAdmin(ctx, "page.delete", "page", pageId, { slug: page.slug });
  revalidateContent(CONTENT_TAGS.pages);
  return ok("Page deleted.", { redirectTo: "/admin/pages" });
}

/* ---------- Site globals, theme and strings ---------- */

const globalKey = z.enum(GLOBAL_KEYS as [GlobalKey, ...GlobalKey[]]);

export type GlobalSaveResult = { status: "ok"; message: string } | { status: "error"; message: string; errors?: { path: string; message: string }[] };

export async function saveGlobal(key: string, input: unknown): Promise<GlobalSaveResult> {
  const ctx = await requireAdmin("/admin/site");
  const k = globalKey.safeParse(key);
  if (!k.success) return { status: "error", message: "Unknown setting." };
  const r = parseGlobal(k.data, input);
  if (!r.ok) return { status: "error", message: r.errors[0]?.message ?? "Some fields need a look.", errors: r.errors };
  const before = (await dbGetStoredGlobals(ctx.db))[k.data];
  await dbSaveGlobal(ctx.db, k.data, r.value, ctx.actorId);
  await dbAddRevision(ctx.db, "site", k.data, r.value, "Saved", ctx.actorId);
  await auditAdmin(ctx, `site.${k.data}`, "site_settings", k.data, changes({ value: before }, { value: r.value }));
  revalidateContent(CONTENT_TAGS.site);
  return { status: "ok", message: "Saved. The site is updated." };
}

/** Back to the built-in default (stored as null). */
export async function resetGlobal(key: string): Promise<GlobalSaveResult> {
  const ctx = await requireAdmin("/admin/site");
  const k = z.enum(["theme", ...GLOBAL_KEYS] as [string, ...string[]]).safeParse(key);
  if (!k.success) return { status: "error", message: "Unknown setting." };
  const before = (await dbGetStoredGlobals(ctx.db))[k.data as GlobalKey | "theme"];
  if (before) await dbAddRevision(ctx.db, "site", k.data, before, "Before reset", ctx.actorId);
  await dbSaveGlobal(ctx.db, k.data as GlobalKey | "theme", null, ctx.actorId);
  await auditAdmin(ctx, `site.${k.data}.reset`, "site_settings", k.data);
  revalidateContent(CONTENT_TAGS.site);
  return { status: "ok", message: "Back to the default." };
}

/** Restores a saved version of a global or the theme. */
export async function restoreGlobalRevision(revisionId: string): Promise<GlobalSaveResult> {
  const ctx = await requireAdmin("/admin/site");
  if (!isUuid(revisionId)) return { status: "error", message: "Unknown revision." };
  const rev = await dbGetRevision(ctx.db, revisionId);
  if (!rev || rev.entity !== "site") return { status: "error", message: "Unknown revision." };
  if (rev.entityKey === "theme") return saveTheme(rev.snapshot);
  return saveGlobal(rev.entityKey, rev.entityKey === "errorPages" ? toEditableErrors(rev.snapshot) : rev.snapshot);
}

function toEditableErrors(v: unknown) {
  const e = (v ?? {}) as { notFound?: unknown; serverError?: unknown };
  return { notFound: e.notFound ? [e.notFound] : [], serverError: e.serverError ? [e.serverError] : [] };
}

export async function saveTheme(input: unknown): Promise<GlobalSaveResult> {
  const ctx = await requireAdmin("/admin/theme");
  const r = themeSchema.safeParse(input);
  if (!r.success) {
    const errors = r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    return { status: "error", message: errors[0]?.message ?? "Check the theme.", errors };
  }
  const before = (await dbGetStoredGlobals(ctx.db)).theme;
  await dbSaveGlobal(ctx.db, "theme", r.data, ctx.actorId);
  await dbAddRevision(ctx.db, "site", "theme", r.data, "Saved", ctx.actorId);
  await auditAdmin(ctx, "site.theme", "site_settings", "theme", changes({ value: before }, { value: r.data }));
  revalidateContent(CONTENT_TAGS.site);
  return { status: "ok", message: "Theme saved. The site is updated." };
}

const stringsInput = z.record(z.string(), z.string().max(600, { error: "Keep each text under 600 characters." }));

/** Saves changed microcopy. An empty value goes back to the default. */
export async function saveStrings(input: unknown): Promise<GlobalSaveResult> {
  const ctx = await requireAdmin("/admin/strings");
  const r = stringsInput.safeParse(input);
  if (!r.success) return { status: "error", message: r.error.issues[0]?.message ?? "Check the texts." };
  const unknown = Object.keys(r.data).filter((k) => !isStringKey(k));
  if (unknown.length) return { status: "error", message: `Unknown text: ${unknown[0]}` };
  // Saving a default verbatim is the same as no override.
  const clean = Object.fromEntries(
    Object.entries(r.data).map(([k, v]) => {
      const key = k as keyof typeof STRING_DEFS;
      return [k, v.trim() === STRING_DEFS[key].default || !stringValueOk(key, v.trim()) ? "" : v.trim()];
    }),
  );
  const before = await dbGetStringOverrides(ctx.db);
  await dbSaveStrings(ctx.db, clean, ctx.actorId);
  await dbAddRevision(ctx.db, "site", "strings", { ...before, ...clean }, `Saved ${Object.keys(clean).length} text(s)`, ctx.actorId);
  await auditAdmin(ctx, "site.strings", "site_strings", "-", changes(before, clean));
  revalidateContent(CONTENT_TAGS.site);
  return { status: "ok", message: "Saved. The site is updated." };
}
