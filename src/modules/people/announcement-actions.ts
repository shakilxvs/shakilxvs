"use server";

import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { announcements } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";

const schema = z.object({
  title: z.string().trim().min(1, { error: "Add a title." }).max(120),
  body: z.string().trim().max(2000).default(""),
});

/** Posts a short announcement to the team hub. */
export async function postAnnouncement(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/announcements");
  const parsed = schema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const [row] = await ctx.db.insert(announcements).values({ ...parsed.data, authorId: ctx.actorId }).returning({ id: announcements.id });
  await auditAdmin(ctx, "announcement.create", "announcement", row.id, { title: parsed.data.title });
  revalidatePath("/admin/announcements");
  revalidatePath("/hub");
  return ok("Posted to the team hub.");
}

/** Takes an announcement off the hub (kept in history). */
export async function archiveAnnouncement(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/announcements");
  const parsed = z.object({ id: z.uuid() }).safeParse(formObject(fd));
  if (!parsed.success) return fail("This announcement no longer exists.");
  const [row] = await ctx.db
    .update(announcements)
    .set({ archivedAt: new Date() })
    .where(and(eq(announcements.id, parsed.data.id), isNull(announcements.archivedAt)))
    .returning({ id: announcements.id });
  if (!row) return fail("Already archived.");
  await auditAdmin(ctx, "announcement.archive", "announcement", row.id);
  revalidatePath("/admin/announcements");
  revalidatePath("/hub");
  return ok("Archived.");
}

/** Puts an archived announcement back on the hub. */
export async function restoreAnnouncement(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/announcements");
  const parsed = z.object({ id: z.uuid() }).safeParse(formObject(fd));
  if (!parsed.success) return fail("This announcement no longer exists.");
  const [row] = await ctx.db.update(announcements).set({ archivedAt: null }).where(eq(announcements.id, parsed.data.id)).returning({ id: announcements.id });
  if (!row) return fail("This announcement no longer exists.");
  await auditAdmin(ctx, "announcement.restore", "announcement", row.id);
  revalidatePath("/admin/announcements");
  revalidatePath("/hub");
  return ok("Restored. It is back on the hub.");
}

/** Deletes an archived announcement for good. */
export async function deleteAnnouncement(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/announcements");
  const parsed = z.object({ id: z.uuid() }).safeParse(formObject(fd));
  if (!parsed.success) return fail("This announcement no longer exists.");
  const [row] = await ctx.db
    .delete(announcements)
    .where(and(eq(announcements.id, parsed.data.id), isNotNull(announcements.archivedAt)))
    .returning({ id: announcements.id, title: announcements.title });
  if (!row) return fail("Archive it first, then delete it.");
  await auditAdmin(ctx, "announcement.delete", "announcement", row.id, { title: row.title });
  revalidatePath("/admin/announcements");
  return ok("Deleted for good.");
}
