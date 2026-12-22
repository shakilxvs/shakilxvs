"use server";

import { eq } from "drizzle-orm";
import { clientLogos, testimonials } from "@/lib/db/schema";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, isUniqueViolation, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes, moveRow, nextSortOrder } from "@/modules/admin/write";
import { logoSchema, TESTIMONIAL_ACTIONS } from "./admin-schema";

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

/**
 * Publish, unpublish, archive or (un)feature a testimonial. The words, name, role and company
 * are never editable here: testimonials stay exactly as the client gave them.
 */
export async function setTestimonial(id: string, action: (typeof TESTIMONIAL_ACTIONS)[number]): Promise<void> {
  const ctx = await requireAdmin("/admin/testimonials");
  if (!TESTIMONIAL_ACTIONS.includes(action)) return;
  const [row] = await ctx.db.select().from(testimonials).where(eq(testimonials.id, id)).limit(1);
  if (!row) return;
  const set =
    action === "feature" || action === "unfeature"
      ? { featured: action === "feature" }
      : action === "publish"
        ? { status: "published" as const, publishedAt: row.publishedAt ?? new Date() }
        : { status: action === "archive" ? ("archived" as const) : ("draft" as const) };
  await ctx.db.update(testimonials).set({ ...set, updatedBy: ctx.actorId }).where(eq(testimonials.id, id));
  await auditAdmin(ctx, `testimonial.${action}`, "testimonial", id);
  revalidateContent(CONTENT_TAGS.showcase);
}

export async function moveTestimonial(id: string, dir: "up" | "down"): Promise<void> {
  const ctx = await requireAdmin("/admin/testimonials");
  if (await moveRow(ctx.db, testimonials, { id: testimonials.id, order: testimonials.sortOrder }, id, dir)) {
    await auditAdmin(ctx, "testimonial.move", "testimonial", id, { dir });
    revalidateContent(CONTENT_TAGS.showcase);
  }
}
