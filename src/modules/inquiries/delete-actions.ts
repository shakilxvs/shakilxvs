"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { inquiries } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { fail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";

/** Deletes an archived inquiry (and its notes) for good, e.g. spam. A client made from it stays. */
export async function deleteInquiry(id: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/inquiries");
  if (!z.uuid().safeParse(id).success) return fail("This inquiry no longer exists.");
  const [row] = await ctx.db.select({ id: inquiries.id, archivedAt: inquiries.archivedAt, type: inquiries.type }).from(inquiries).where(eq(inquiries.id, id)).limit(1);
  if (!row) redirect("/admin/inquiries?view=archived&deleted=1");
  if (!row.archivedAt) return fail("Archive this inquiry first, then delete it.");
  await ctx.db.delete(inquiries).where(eq(inquiries.id, id));
  await auditAdmin(ctx, "inquiry.delete", "inquiry", id, { type: row.type });
  revalidatePath("/admin", "layout");
  redirect("/admin/inquiries?view=archived&deleted=1");
}
