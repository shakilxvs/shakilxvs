"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { services } from "@/lib/db/schema";
import { slugify } from "@/lib/markdown";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, isUniqueViolation, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes, isTaken, moveRow, nextSortOrder } from "@/modules/admin/write";
import { INTENT_MESSAGES, nextStatus } from "@/modules/admin/publish";
import { serviceSchema } from "./admin-schema";

/** Create or update a service. `intent` decides the status (save keeps it). Audited and revalidated. */
export async function saveService(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/services");
  const parsed = serviceSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, intent, ...v } = parsed.data;

  const before = id ? (await ctx.db.select().from(services).where(eq(services.id, id)).limit(1))[0] : undefined;
  if (id && !before) return fail("This service no longer exists.");

  const finalSlug = v.slug || slugify(v.name);
  if (!finalSlug) return fail("Some fields need a look.", { slug: "Add a slug." });
  if (await isTaken(ctx.db, services, services.slug, services.id, finalSlug, id)) {
    return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used by another service.` });
  }

  const status = nextStatus(intent, before?.status);
  const values = { ...v, slug: finalSlug, status, updatedBy: ctx.actorId };
  const publishedAt = status === "published" ? (before?.publishedAt ?? new Date()) : (before?.publishedAt ?? null);

  try {
    let rowId = id;
    if (before && id) {
      await ctx.db.update(services).set({ ...values, publishedAt }).where(eq(services.id, id));
    } else {
      const sortOrder = await nextSortOrder(ctx.db, services, services.sortOrder);
      const [row] = await ctx.db.insert(services).values({ ...values, sortOrder, publishedAt }).returning({ id: services.id });
      rowId = row.id;
    }
    const action = before ? (intent === "save" ? "service.update" : `service.${intent}`) : "service.create";
    await auditAdmin(ctx, action, "service", rowId!, changes(before ?? null, values));
    if (status === "published" || before?.status === "published") revalidateContent(CONTENT_TAGS.services);
    return ok(INTENT_MESSAGES[intent], before ? { id: rowId } : { id: rowId, redirectTo: `/admin/services/${rowId}` });
  } catch (err) {
    if (isUniqueViolation(err)) return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used.` });
    throw err;
  }
}

/** Move a service up or down in the public order. */
export async function moveService(id: string, dir: "up" | "down"): Promise<void> {
  const ctx = await requireAdmin("/admin/services");
  const parsed = z.object({ id: z.uuid(), dir: z.enum(["up", "down"]) }).safeParse({ id, dir });
  if (!parsed.success) return;
  if (await moveRow(ctx.db, services, { id: services.id, order: services.sortOrder }, parsed.data.id, parsed.data.dir)) {
    await auditAdmin(ctx, "service.reorder", "service", parsed.data.id, { dir: parsed.data.dir });
    revalidateContent(CONTENT_TAGS.services);
  }
}
