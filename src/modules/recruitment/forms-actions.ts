"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { formFields, forms, jobs } from "@/lib/db/schema";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, ok, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes } from "@/modules/admin/write";
import { formDefSchema } from "./form-schema";
import { dbFormFields } from "./forms";

type FormDef = z.output<typeof formDefSchema>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Writes a form and its ordered questions. Questions are replaced in one go (ids kept), so the
 * order is exactly the list. Past applications are unaffected: they keep a copy of the
 * questions they answered.
 */
async function writeForm(tx: Tx, formId: string | null, v: FormDef, actorId: string, template = false): Promise<string> {
  let fid = formId;
  if (fid) {
    await tx.update(forms).set({ name: v.name, description: v.description, updatedBy: actorId }).where(eq(forms.id, fid));
    await tx.delete(formFields).where(eq(formFields.formId, fid));
  } else {
    const [row] = await tx.insert(forms).values({ name: v.name, description: v.description, template, updatedBy: actorId }).returning({ id: forms.id });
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
}

const fieldSummary = (v: FormDef) => v.fields.map((f) => `${f.key}:${f.type}${f.required ? "*" : ""}`);

function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Some questions need a look.";
}

/** Where a form is edited: templates under Careers, other forms in the library. */
const formHref = (id: string, template: boolean) => (template ? `/admin/jobs/templates/${id}` : `/admin/forms/${id}`);

/** Saves a form from the forms library or a template from Careers → Form templates (name, notes and questions). */
export async function saveForm(formId: string | null, payload: unknown, opts: { template?: boolean } = {}): Promise<ActionState> {
  const ctx = await requireAdmin(opts.template ? "/admin/jobs/templates" : "/admin/forms");
  const idCheck = z.uuid().nullable().safeParse(formId);
  if (!idCheck.success) return fail("This form no longer exists.");
  const parsed = formDefSchema.safeParse(payload);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const v = parsed.data;

  const before = formId ? (await ctx.db.select().from(forms).where(eq(forms.id, formId)).limit(1))[0] : undefined;
  if (formId && !before) return fail("This form no longer exists.");

  const template = before ? before.template : Boolean(opts.template);
  const rowId = await ctx.db.transaction((tx) => writeForm(tx, before ? formId : null, v, ctx.actorId, template));
  await auditAdmin(ctx, before ? "form.update" : "form.create", "form", rowId, {
    ...changes(before ?? null, { name: v.name, description: v.description }),
    ...(template ? { template: true } : {}),
    fields: fieldSummary(v),
  });
  revalidateContent(CONTENT_TAGS.jobs);
  const message = template ? "Template saved. Roles that started from it keep their own questions." : "Saved. Roles using this form show the new questions.";
  return ok(message, before ? { id: rowId } : { id: rowId, redirectTo: formHref(rowId, template) });
}

/**
 * Saves the questions on screen (a role's, or any form's) as a new template, offered under
 * "Start from" on every role. Roles never share a template: starting from one copies it.
 */
export async function saveFormTemplate(payload: unknown): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/jobs/templates");
  const input = z.object({ name: z.unknown(), fields: z.unknown() }).safeParse(payload);
  const parsed = formDefSchema.safeParse({
    name: input.success ? input.data.name : "",
    description: "",
    fields: input.success ? input.data.fields : [],
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  if (!parsed.data.fields.length) return fail("Add at least one question before saving a template.");
  const v = { ...parsed.data, fields: parsed.data.fields.map((f) => ({ ...f, id: undefined })) };
  const rowId = await ctx.db.transaction((tx) => writeForm(tx, null, v, ctx.actorId, true));
  await auditAdmin(ctx, "form.create", "form", rowId, { template: true, fields: fieldSummary(v) });
  return ok(`Saved as the template “${v.name}”. Pick it under Start from on any role.`, { id: rowId });
}

/** Copies a form or template (questions and notes) under a new name; the copy starts unpublished if it is a template. */
export async function duplicateForm(formId: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/forms");
  if (!z.uuid().safeParse(formId).success) return fail("This form no longer exists.");
  const [src] = await ctx.db.select().from(forms).where(eq(forms.id, formId)).limit(1);
  if (!src) return fail("This form no longer exists.");
  const fields = await dbFormFields(ctx.db, src.id);
  const parsed = formDefSchema.safeParse({ name: `${src.name.slice(0, 113)} (copy)`, description: src.description, fields });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const rowId = await ctx.db.transaction(async (tx) => {
    const id = await writeForm(tx, null, parsed.data, ctx.actorId, src.template);
    if (src.template) await tx.update(forms).set({ status: "archived" }).where(eq(forms.id, id));
    return id;
  });
  await auditAdmin(ctx, "form.copy", "form", rowId, { from: src.id });
  return ok(src.template ? "Copied. The copy is unpublished until you publish it." : "Copied.", { id: rowId, redirectTo: formHref(rowId, src.template) });
}

/**
 * Saves a role's application form from the role editor. A role without a form (or with an
 * archived one) gets a new form named after it; otherwise its form is updated in place.
 */
export async function saveRoleForm(jobId: string, payload: unknown): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/jobs");
  if (!z.uuid().safeParse(jobId).success) return fail("This role no longer exists.");
  const [job] = await ctx.db.select({ id: jobs.id, title: jobs.title, formId: jobs.formId }).from(jobs).where(eq(jobs.id, jobId)).limit(1);
  if (!job) return fail("This role no longer exists.");
  const [form] = job.formId ? await ctx.db.select().from(forms).where(eq(forms.id, job.formId)).limit(1) : [];
  // A template is never edited from a role: the role gets its own form instead.
  const live = form && form.status === "active" && !form.template ? form : undefined;

  const fieldsOnly = z.object({ fields: z.unknown() }).safeParse(payload);
  const parsed = formDefSchema.safeParse({
    name: live?.name ?? job.title,
    description: live?.description ?? "",
    fields: fieldsOnly.success ? fieldsOnly.data.fields : [],
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const v = parsed.data;

  const formId = await ctx.db.transaction(async (tx) => {
    const fid = await writeForm(tx, live?.id ?? null, v, ctx.actorId);
    if (fid !== job.formId) await tx.update(jobs).set({ formId: fid, updatedBy: ctx.actorId }).where(eq(jobs.id, job.id));
    return fid;
  });
  await auditAdmin(ctx, live ? "form.update" : "form.create", "form", formId, { job: job.id, fields: fieldSummary(v) });
  revalidateContent(CONTENT_TAGS.jobs);
  return ok("Form saved. The apply page shows these questions now.", { id: formId });
}

/** Gives a role its own copy of a form it shares with other roles, so edits stop affecting them. */
export async function detachRoleForm(jobId: string): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/jobs");
  if (!z.uuid().safeParse(jobId).success) return fail("This role no longer exists.");
  const [job] = await ctx.db.select({ id: jobs.id, title: jobs.title, formId: jobs.formId }).from(jobs).where(eq(jobs.id, jobId)).limit(1);
  if (!job?.formId) return fail("This role has no form to copy.");
  const fields = await dbFormFields(ctx.db, job.formId);
  const parsed = formDefSchema.safeParse({ name: job.title, description: "", fields });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const formId = await ctx.db.transaction(async (tx) => {
    const fid = await writeForm(tx, null, parsed.data, ctx.actorId);
    await tx.update(jobs).set({ formId: fid, updatedBy: ctx.actorId }).where(eq(jobs.id, job.id));
    return fid;
  });
  await auditAdmin(ctx, "form.copy", "form", formId, { job: job.id, from: job.formId });
  revalidateContent(CONTENT_TAGS.jobs);
  return ok("This role now has its own copy of the form.", { id: formId });
}

/**
 * Archives or restores a form. Roles using an archived form ask the default questions. For a
 * template this is unpublish and publish: only published templates are offered under Start from.
 */
export async function setFormStatus(formId: string, status: "active" | "archived"): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/forms");
  const parsed = z.object({ id: z.uuid(), status: z.enum(["active", "archived"]) }).safeParse({ id: formId, status });
  if (!parsed.success) return fail("This form no longer exists.");
  const [row] = await ctx.db
    .update(forms)
    .set({ status: parsed.data.status, updatedBy: ctx.actorId })
    .where(eq(forms.id, parsed.data.id))
    .returning({ id: forms.id, template: forms.template });
  if (!row) return fail("This form no longer exists.");
  const off = parsed.data.status === "archived";
  await auditAdmin(ctx, `form.${row.template ? (off ? "unpublish" : "publish") : off ? "archive" : "restore"}`, "form", row.id);
  revalidateContent(CONTENT_TAGS.jobs);
  if (row.template) return ok(off ? "Unpublished. Roles no longer see it under Start from." : "Published. Every role can start from it.");
  return ok(off ? "Archived. Roles using it ask the default questions." : "Restored.");
}
