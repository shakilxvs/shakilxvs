"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { projects } from "@/lib/db/schema";
import { slugify } from "@/lib/markdown";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, isUniqueViolation, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes, isTaken, moveRow, nextSortOrder } from "@/modules/admin/write";
import { INTENT_MESSAGES, nextStatus } from "@/modules/admin/publish";
import { projectSchema } from "./admin-schema";

/** Create or update a case study. `intent` decides the status (save keeps it). Audited and revalidated. */
export async function saveProject(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/projects");
  const parsed = projectSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, intent, ...v } = parsed.data;

  const before = id ? (await ctx.db.select().from(projects).where(eq(projects.id, id)).limit(1))[0] : undefined;
  if (id && !before) return fail("This project no longer exists.");

  const finalSlug = v.slug || slugify(v.title);
  if (!finalSlug) return fail("Some fields need a look.", { slug: "Add a slug." });
  if (await isTaken(ctx.db, projects, projects.slug, projects.id, finalSlug, id)) {
    return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used by another project.` });
  }

  const status = nextStatus(intent, before?.status);
  const values = { ...v, slug: finalSlug, status, updatedBy: ctx.actorId };
  const publishedAt = status === "published" ? (before?.publishedAt ?? new Date()) : (before?.publishedAt ?? null);

  try {
    let rowId = id;
    if (before && id) {
      await ctx.db.update(projects).set({ ...values, publishedAt }).where(eq(projects.id, id));
    } else {
      const sortOrder = await nextSortOrder(ctx.db, projects, projects.sortOrder);
      const [row] = await ctx.db.insert(projects).values({ ...values, sortOrder, publishedAt }).returning({ id: projects.id });
      rowId = row.id;
    }
    const action = before ? (intent === "save" ? "project.update" : `project.${intent}`) : "project.create";
    await auditAdmin(ctx, action, "project", rowId!, changes(before ?? null, values));
    if (status === "published" || before?.status === "published") revalidateContent(CONTENT_TAGS.projects);
    return ok(INTENT_MESSAGES[intent], before ? { id: rowId } : { id: rowId, redirectTo: `/admin/projects/${rowId}` });
  } catch (err) {
    if (isUniqueViolation(err)) return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used.` });
    throw err;
  }
}

/** Move a project up or down in the public order. */
export async function moveProject(id: string, dir: "up" | "down"): Promise<void> {
  const ctx = await requireAdmin("/admin/projects");
  const parsed = z.object({ id: z.uuid(), dir: z.enum(["up", "down"]) }).safeParse({ id, dir });
  if (!parsed.success) return;
  if (await moveRow(ctx.db, projects, { id: projects.id, order: projects.sortOrder }, parsed.data.id, parsed.data.dir)) {
    await auditAdmin(ctx, "project.reorder", "project", parsed.data.id, { dir: parsed.data.dir });
    revalidateContent(CONTENT_TAGS.projects);
  }
}
