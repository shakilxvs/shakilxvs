"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { people, roles, sessions } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { CONTENT_TAGS } from "@/modules/content/source";

/**
 * Deletes an archived profile for good. Their sign-in (if any) loses team access and is signed
 * out; the account itself stays, as do their past applications. Founders can't be deleted.
 */
export async function deletePerson(id: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/people");
  if (!z.uuid().safeParse(id).success) return fail("This person no longer exists.");
  const [row] = await ctx.db.select({ id: people.id, name: people.name, status: people.status, isFounder: people.isFounder, userId: people.userId }).from(people).where(eq(people.id, id)).limit(1);
  if (!row) redirect("/admin/people?deleted=1");
  if (row.isFounder) return fail("Founders can't be deleted.");
  if (row.status !== "archived") return fail("Archive this person first, then delete them.");
  await ctx.db.transaction(async (tx) => {
    if (row.userId) {
      await tx.delete(roles).where(and(eq(roles.userId, row.userId), eq(roles.role, "team")));
      await tx.delete(sessions).where(eq(sessions.userId, row.userId));
    }
    await tx.delete(people).where(eq(people.id, id));
  });
  await auditAdmin(ctx, "person.delete", "person", id, { name: row.name });
  revalidateContent(CONTENT_TAGS.people);
  revalidatePath("/admin/people");
  redirect("/admin/people?deleted=1");
}
