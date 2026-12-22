"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { formFields, forms } from "@/lib/db/schema";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, ok, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes } from "@/modules/admin/write";
import { formDefSchema } from "./form-schema";

/**
 * Saves a whole form from the builder: name, description and the ordered questions.
 * Questions are replaced in one transaction (ids kept), so the order is exactly the list.
 * Past applications are unaffected: they keep a copy of the questions they answered.
 */
export async function saveForm(formId: string | null, payload: unknown): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/forms");
  const idCheck = z.uuid().nullable().safeParse(formId);
  if (!idCheck.success) return fail("This form no longer exists.");
  const parsed = formDefSchema.safeParse(payload);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(issue?.message ?? "Some questions need a look.");
  }
  const v = parsed.data;

  const before = formId ? (await ctx.db.select().from(forms).where(eq(forms.id, formId)).limit(1))[0] : undefined;
  if (formId && !before) return fail("This form no longer exists.");

  const rowId = await ctx.db.transaction(async (tx) => {
    let fid = formId;
    if (before && fid) {
      await tx.update(forms).set({ name: v.name, description: v.description, updatedBy: ctx.actorId }).where(eq(forms.id, fid));
      await tx.delete(formFields).where(eq(formFields.formId, fid));
    } else {
      const [row] = await tx.insert(forms).values({ name: v.name, description: v.description, updatedBy: ctx.actorId }).returning({ id: forms.id });
      fid = row.id;
    }
    if (v.fields.length) {
      await tx.insert(formFields).values(
        v.fields.map((f, i) => ({
          ...(f.id ? { id: f.id } : {}),
          formId: fid!,
          key: f.key,
          type: f.type,
          label: f.label,
          help: f.help,
          required: f.required,
          options: f.options,
          config: f.config,
          sortOrder: i + 1,
        })),
      );
    }
    return fid!;
  });

  await auditAdmin(ctx, before ? "form.update" : "form.create", "form", rowId, {
    ...changes(before ?? null, { name: v.name, description: v.description }),
    fields: v.fields.map((f) => `${f.key}:${f.type}${f.required ? "*" : ""}`),
  });
  revalidateContent(CONTENT_TAGS.jobs);
  return ok("Saved. Roles using this form show the new questions.", before ? { id: rowId } : { id: rowId, redirectTo: `/admin/forms/${rowId}` });
}

/** Archives or restores a form. Roles using an archived form ask the default questions. */
export async function setFormStatus(formId: string, status: "active" | "archived"): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/forms");
  const parsed = z.object({ id: z.uuid(), status: z.enum(["active", "archived"]) }).safeParse({ id: formId, status });
  if (!parsed.success) return fail("This form no longer exists.");
  const [row] = await ctx.db.update(forms).set({ status: parsed.data.status, updatedBy: ctx.actorId }).where(eq(forms.id, parsed.data.id)).returning({ id: forms.id });
  if (!row) return fail("This form no longer exists.");
  await auditAdmin(ctx, `form.${parsed.data.status === "archived" ? "archive" : "restore"}`, "form", row.id);
  revalidateContent(CONTENT_TAGS.jobs);
  return ok(parsed.data.status === "archived" ? "Archived. Roles using it ask the default questions." : "Restored.");
}
