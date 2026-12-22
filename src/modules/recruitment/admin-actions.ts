"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { formFields, forms, jobs } from "@/lib/db/schema";
import { slugify } from "@/lib/markdown";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { INTENT_MESSAGES } from "@/modules/admin/publish";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, isUniqueViolation, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes, isTaken, moveRow, nextSortOrder } from "@/modules/admin/write";
import type { JobStatus } from "./admin";
import { jobSchema, type JobIntent } from "./admin-schema";
import { formDefSchema } from "./form-schema";
import { FORM_TEMPLATES } from "./form-templates";
import { CLOSED_STATUSES } from "./role-status";

/** Statuses with a public page: open, or closed with a notice. */
const onSite = (status?: string) => status === "published" || (CLOSED_STATUSES as readonly string[]).includes(status ?? "");

/** Status after a submit: publish and archive set it; save keeps the select (new rows start as drafts). */
function nextJobStatus(intent: JobIntent, selected: JobStatus | undefined, current: JobStatus | undefined): JobStatus {
  if (intent === "publish") return "published";
  if (intent === "close") return "closed";
  if (intent === "archive") return "archived";
  if (intent === "restore") return "draft";
  return selected ?? current ?? "draft";
}

/**
 * A new role's questions, built on its Application form tab before the first save (JSON in
 * `startFields`). Missing means the Standard template.
 */
function startingForm(fd: FormData, title: string) {
  const raw = fd.get("startFields");
  let fields: unknown = FORM_TEMPLATES[0].fields;
  if (typeof raw === "string" && raw) {
    try {
      fields = JSON.parse(raw);
    } catch {
      fields = null;
    }
  }
  return formDefSchema.safeParse({ name: title, fields });
}

/** Create or update a role. Audited; revalidated when it is or was published. */
export async function saveJob(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/jobs");
  const parsed = jobSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, intent, status: selected, ...v } = parsed.data;

  if (v.postedOn && v.validThrough && v.validThrough < v.postedOn) {
    return fail("Some fields need a look.", { validThrough: "The closing date is before the posting date." });
  }

  const before = id ? (await ctx.db.select().from(jobs).where(eq(jobs.id, id)).limit(1))[0] : undefined;
  if (id && !before) return fail("This role no longer exists.");

  const finalSlug = v.slug || slugify(v.title);
  if (!finalSlug) return fail("Some fields need a look.", { slug: "Add a slug." });
  if (await isTaken(ctx.db, jobs, jobs.slug, jobs.id, finalSlug, id)) {
    return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used by another role.` });
  }

  const starter = before ? null : startingForm(fd, v.title);
  if (starter && !starter.success) {
    return fail("The application form needs a look.", { startFields: starter.error.issues[0]?.message ?? "Some questions need a look." });
  }

  const status = nextJobStatus(intent, selected, before?.status);
  const published = status === "published";
  const values = {
    ...v,
    slug: finalSlug,
    location: v.location || "Remote",
    // A published role always has a posting date (the careers list sorts by it).
    postedOn: v.postedOn ?? (published ? new Date().toISOString().slice(0, 10) : null),
    status,
    updatedBy: ctx.actorId,
  };
  const publishedAt = published ? (before?.publishedAt ?? new Date()) : (before?.publishedAt ?? null);

  try {
    let rowId = id;
    if (before && id) {
      await ctx.db.update(jobs).set({ ...values, publishedAt }).where(eq(jobs.id, id));
    } else {
      const sortOrder = await nextSortOrder(ctx.db, jobs, jobs.sortOrder);
      // A new role gets its own form: the questions built before saving, or the Standard template.
      const start = starter!.data!;
      rowId = await ctx.db.transaction(async (tx) => {
        const [form] = await tx.insert(forms).values({ name: start.name, updatedBy: ctx.actorId }).returning({ id: forms.id });
        if (start.fields.length) {
          await tx.insert(formFields).values(
            start.fields.map((f, i) => ({ formId: form.id, key: f.key, type: f.type, label: f.label, help: f.help, required: f.required, options: f.options, config: f.config, sortOrder: i + 1 })),
          );
        }
        const [row] = await tx.insert(jobs).values({ ...values, formId: form.id, sortOrder, publishedAt }).returning({ id: jobs.id });
        return row.id;
      });
    }
    const action = before ? (intent === "save" ? "job.update" : `job.${intent}`) : "job.create";
    await auditAdmin(ctx, action, "job", rowId!, { ...changes(before ?? null, values), ...(starter?.data ? { questions: starter.data.fields.length } : {}) });
    // Open roles and closed ones (whose page shows a notice) are both public: refresh either way.
    const live = onSite(status) || onSite(before?.status);
    if (live) revalidateContent(CONTENT_TAGS.jobs);
    const message =
      intent === "close"
        ? "Closed. The role is off the site and keeps its applicants."
        : intent === "publish"
          ? "Open. The role is on /careers and taking applications."
          : intent !== "save"
            ? INTENT_MESSAGES[intent]
            : live
              ? "Saved. The public pages refresh on their next visit."
              : "Saved.";
    return ok(message, before ? { id: rowId } : { id: rowId, redirectTo: `/admin/jobs/${rowId}?created=1` });
  } catch (err) {
    if (isUniqueViolation(err)) return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used.` });
    throw err;
  }
}

/** Move a role up or down in the console order. */
export async function moveJob(id: string, dir: "up" | "down"): Promise<void> {
  const ctx = await requireAdmin("/admin/jobs");
  const parsed = z.object({ id: z.uuid(), dir: z.enum(["up", "down"]) }).safeParse({ id, dir });
  if (!parsed.success) return;
  if (await moveRow(ctx.db, jobs, { id: jobs.id, order: jobs.sortOrder }, parsed.data.id, parsed.data.dir)) {
    await auditAdmin(ctx, "job.reorder", "job", parsed.data.id, { dir: parsed.data.dir });
    revalidateContent(CONTENT_TAGS.jobs);
  }
}
