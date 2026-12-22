"use server";

import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { clientLogos, siteSettings, testimonials } from "@/lib/db/schema";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, isUniqueViolation, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes, moveRow, nextSortOrder } from "@/modules/admin/write";
import { logoSchema, TESTIMONIAL_ACTIONS, type TestimonialAction } from "./admin-schema";
import { parseTestimonial } from "./testimonial-fields";

/** Create or update a "Worked with" mark. Audited, then the public pages refresh. */
export async function saveLogo(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/logos");
  const parsed = logoSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, ...v } = parsed.data;
  const before = id ? (await ctx.db.select().from(clientLogos).where(eq(clientLogos.id, id)).limit(1))[0] : undefined;
  if (id && !before) return fail("This logo no longer exists.");
  try {
    let rowId = id;
    if (before && id) {
      await ctx.db.update(clientLogos).set({ ...v, updatedBy: ctx.actorId }).where(eq(clientLogos.id, id));
    } else {
      const sortOrder = await nextSortOrder(ctx.db, clientLogos, clientLogos.sortOrder);
      const [row] = await ctx.db.insert(clientLogos).values({ ...v, sortOrder, updatedBy: ctx.actorId }).returning({ id: clientLogos.id });
      rowId = row.id;
    }
    await auditAdmin(ctx, before ? "logo.update" : "logo.create", "client_logo", rowId!, changes(before ?? null, v));
    revalidateContent(CONTENT_TAGS.showcase);
    return ok("Saved. The site is updating.", { redirectTo: "/admin/logos" });
  } catch (err) {
    if (isUniqueViolation(err)) return fail("Some fields need a look.", { name: `“${v.name}” is already in the list.` });
    throw err;
  }
}

/** Show or hide one mark (no hard deletes: a hidden mark stays in the list). */
export async function toggleLogo(id: string): Promise<void> {
  const ctx = await requireAdmin("/admin/logos");
  const [row] = await ctx.db.select().from(clientLogos).where(eq(clientLogos.id, id)).limit(1);
  if (!row) return;
  await ctx.db.update(clientLogos).set({ visible: !row.visible, updatedBy: ctx.actorId }).where(eq(clientLogos.id, id));
  await auditAdmin(ctx, row.visible ? "logo.hide" : "logo.show", "client_logo", id);
  revalidateContent(CONTENT_TAGS.showcase);
}

export async function moveLogo(id: string, dir: "up" | "down"): Promise<void> {
  const ctx = await requireAdmin("/admin/logos");
  if (await moveRow(ctx.db, clientLogos, { id: clientLogos.id, order: clientLogos.sortOrder }, id, dir)) {
    await auditAdmin(ctx, "logo.move", "client_logo", id, { dir });
    revalidateContent(CONTENT_TAGS.showcase);
  }
}

/** What each action sets. A pending (sent-in) testimonial is published only through approve. */
function actionSet(row: typeof testimonials.$inferSelect, action: TestimonialAction) {
  switch (action) {
    case "feature":
    case "unfeature":
      return { featured: action === "feature" };
    case "publish":
    case "approve":
      // Private feedback (the client didn't allow it on the site) is accepted but stays hidden.
      if (!row.publicConsent) return action === "approve" ? { pending: false, status: "draft" as const } : null;
      return { status: "published" as const, pending: false, publishedAt: row.publishedAt ?? new Date() };
    case "unpublish":
    case "restore":
      return { status: "draft" as const };
    case "archive":
      return { status: "archived" as const };
    case "decline":
      return { status: "archived" as const, pending: false };
  }
}

/** Publish, hide, archive, restore, (un)feature, approve or decline one testimonial. Audited. */
export async function setTestimonial(id: string, action: TestimonialAction): Promise<void> {
  const ctx = await requireAdmin("/admin/testimonials");
  if (!TESTIMONIAL_ACTIONS.includes(action)) return;
  const [row] = await ctx.db.select().from(testimonials).where(eq(testimonials.id, id)).limit(1);
  if (!row) return;
  const set = actionSet(row, action);
  if (!set) return;
  await ctx.db.update(testimonials).set({ ...set, updatedBy: ctx.actorId }).where(eq(testimonials.id, id));
  await auditAdmin(ctx, `testimonial.${action}`, "testimonial", id);
  revalidateContent(CONTENT_TAGS.showcase);
}

export type TestimonialSaveResult = { ok: true; id: string } | { ok: false; message: string; errors?: { path: string; message: string }[] };

/**
 * Add a testimonial the owner received (a new row starts hidden, so it is read once more before
 * it goes live), or edit one. Never for made-up words: the form says so.
 */
export async function saveTestimonial(id: string | null, input: unknown): Promise<TestimonialSaveResult> {
  const ctx = await requireAdmin("/admin/testimonials");
  const r = parseTestimonial(input);
  if (!r.ok) return { ok: false, message: "Some fields need a look.", errors: r.errors };
  const v = r.value;
  if (id) {
    const [before] = await ctx.db.select().from(testimonials).where(eq(testimonials.id, id)).limit(1);
    if (!before) return { ok: false, message: "This testimonial no longer exists." };
    await ctx.db.update(testimonials).set({ ...v, updatedBy: ctx.actorId }).where(eq(testimonials.id, id));
    await auditAdmin(ctx, "testimonial.update", "testimonial", id, changes(before, v));
    revalidateContent(CONTENT_TAGS.showcase);
    return { ok: true, id };
  }
  const sortOrder = await nextSortOrder(ctx.db, testimonials, testimonials.sortOrder);
  const [row] = await ctx.db
    .insert(testimonials)
    .values({ ...v, source: `manual:${randomBytes(9).toString("base64url")}`, status: "draft", sortOrder, givenAt: new Date(), updatedBy: ctx.actorId })
    .returning({ id: testimonials.id });
  await auditAdmin(ctx, "testimonial.create", "testimonial", row.id);
  revalidateContent(CONTENT_TAGS.showcase);
  return { ok: true, id: row.id };
}

/** Delete one for good (the form asks first). Archive keeps it instead. */
export async function deleteTestimonial(id: string): Promise<void> {
  const ctx = await requireAdmin("/admin/testimonials");
  const [row] = await ctx.db.select().from(testimonials).where(eq(testimonials.id, id)).limit(1);
  if (!row) return;
  await ctx.db.delete(testimonials).where(eq(testimonials.id, id));
  // The words go with the row; the audit keeps only who it was from.
  await auditAdmin(ctx, "testimonial.delete", "testimonial", id, { name: row.name, company: row.company });
  revalidateContent(CONTENT_TAGS.showcase);
}

/**
 * The "ask a client for a testimonial" link: on (keeps the current secret, or makes one),
 * new (a fresh secret; the old link stops working) or off. Returns the secret ("" when off).
 */
export async function setTestimonialLink(mode: "on" | "new" | "off"): Promise<string> {
  const ctx = await requireAdmin("/admin/testimonials");
  const [s] = await ctx.db.select({ token: siteSettings.testimonialLink }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  const token = mode === "off" ? "" : mode === "on" && s?.token ? s.token : randomBytes(18).toString("base64url");
  await ctx.db
    .insert(siteSettings)
    .values({ id: 1, testimonialLink: token, updatedBy: ctx.actorId })
    .onConflictDoUpdate({ target: siteSettings.id, set: { testimonialLink: token, updatedBy: ctx.actorId } });
  await auditAdmin(ctx, `testimonial.link_${mode}`, "site_settings", "1");
  return token;
}

export async function moveTestimonial(id: string, dir: "up" | "down"): Promise<void> {
  const ctx = await requireAdmin("/admin/testimonials");
  if (await moveRow(ctx.db, testimonials, { id: testimonials.id, order: testimonials.sortOrder }, id, dir)) {
    await auditAdmin(ctx, "testimonial.move", "testimonial", id, { dir });
    revalidateContent(CONTENT_TAGS.showcase);
  }
}
