"use server";

import { count, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { forms, jobs } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { CONTENT_TAGS } from "@/modules/content/source";

/**
 * Deletes an archived form, or an unpublished template, for good. Applicants keep their answers
 * (each application stores a copy of its questions); a form a role still uses can't go.
 */
export async function deleteForm(id: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/forms");
  if (!z.uuid().safeParse(id).success) return fail("This form no longer exists.");
  const [row] = await ctx.db.select({ id: forms.id, name: forms.name, status: forms.status, template: forms.template }).from(forms).where(eq(forms.id, id)).limit(1);
  const back = row?.template ? "/admin/jobs/templates?deleted=1" : "/admin/forms?deleted=1";
  if (!row) redirect(back);
  if (row.status === "active") return fail(row.template ? "Unpublish this template first, then delete it." : "Archive this form first, then delete it.");
  const [used] = await ctx.db.select({ n: count() }).from(jobs).where(eq(jobs.formId, id));
  if (Number(used?.n ?? 0)) return fail(`${used.n} ${Number(used.n) === 1 ? "role uses" : "roles use"} this form. Give them another form first.`);
  await ctx.db.delete(forms).where(eq(forms.id, id));
  await auditAdmin(ctx, row.template ? "form_template.delete" : "form.delete", "form", id, { name: row.name });
  revalidateContent(CONTENT_TAGS.jobs);
  redirect(back);
}
