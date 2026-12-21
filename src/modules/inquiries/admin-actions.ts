"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { inquiries, inquiryNotes } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes } from "@/modules/admin/write";
import { inquiryArchiveSchema, inquiryNoteSchema, inquiryStatusSchema } from "./admin-schema";

const GONE = "This inquiry no longer exists.";

async function load(db: Awaited<ReturnType<typeof requireAdmin>>["db"], id: string) {
  const [row] = await db.select().from(inquiries).where(eq(inquiries.id, id)).limit(1);
  return row;
}

/** Moves an inquiry along the pipeline (new, contacted, proposal, won, lost). Audited. */
export async function setInquiryStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/inquiries");
  const parsed = inquiryStatusSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, status } = parsed.data;
  const before = await load(ctx.db, id);
  if (!before) return fail(GONE);
  if (before.status === status) return ok("No change.");

  const values = { status, statusChangedAt: new Date() };
  await ctx.db.update(inquiries).set(values).where(eq(inquiries.id, id));
  await auditAdmin(ctx, "inquiry.status", "inquiry", id, changes(before, { status }));
  // The sidebar shows the number of new inquiries.
  revalidatePath("/admin", "layout");
  return ok("Status updated.");
}

/** Archives (hides from the inbox) or unarchives an inquiry. Audited. */
export async function archiveInquiry(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/inquiries");
  const parsed = inquiryArchiveSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, archive } = parsed.data;
  const before = await load(ctx.db, id);
  if (!before) return fail(GONE);

  const archivedAt = archive === "archive" ? (before.archivedAt ?? new Date()) : null;
  await ctx.db.update(inquiries).set({ archivedAt }).where(eq(inquiries.id, id));
  await auditAdmin(ctx, "inquiry.archive", "inquiry", id, changes(before, { archivedAt }));
  revalidatePath("/admin", "layout");
  return ok(archive === "archive" ? "Archived. It is hidden from the inbox." : "Moved back to the inbox.");
}

/** Adds a private note. Notes are append-only. Audited (without the note text). */
export async function addInquiryNote(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/inquiries");
  const parsed = inquiryNoteSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, body } = parsed.data;
  if (!(await load(ctx.db, id))) return fail(GONE);

  const [note] = await ctx.db
    .insert(inquiryNotes)
    .values({ inquiryId: id, authorId: ctx.actorId, body })
    .returning({ id: inquiryNotes.id });
  await auditAdmin(ctx, "inquiry.note", "inquiry", id, {
    noteId: note.id,
    length: body.length,
  });
  revalidatePath("/admin", "layout");
  return ok("Note added.");
}
