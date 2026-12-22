"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clientLogos } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { CONTENT_TAGS } from "@/modules/content/source";

/** Deletes a hidden "Worked with" mark for good. A shown mark must be hidden first. */
export async function deleteLogo(id: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/logos");
  if (!z.uuid().safeParse(id).success) return fail("That mark could not be found.");
  const [row] = await ctx.db.select().from(clientLogos).where(eq(clientLogos.id, id)).limit(1);
  if (!row) redirect("/admin/logos?deleted=1");
  if (row.visible) return fail("This mark is on the site. Hide it first, then delete it.");
  await ctx.db.delete(clientLogos).where(eq(clientLogos.id, id));
  await auditAdmin(ctx, "logo.delete", "client_logo", id, { name: row.name });
  revalidateContent(CONTENT_TAGS.showcase);
  redirect("/admin/logos?deleted=1");
}
