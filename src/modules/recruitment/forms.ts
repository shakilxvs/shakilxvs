import "server-only";
import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { formFields, forms, jobs } from "@/lib/db/schema";
import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { DEFAULT_FIELDS, type FormFieldDef } from "./form-schema";
import { getJob } from "./queries";

/** A form's questions in order. */
export async function dbFormFields(db: Db, formId: string): Promise<FormFieldDef[]> {
  const rows = await db.select().from(formFields).where(eq(formFields.formId, formId)).orderBy(asc(formFields.sortOrder), asc(formFields.createdAt));
  return rows.map((r) => ({
    key: r.key,
    type: r.type,
    label: r.label,
    help: r.help,
    required: r.required,
    options: r.options ?? [],
    config: r.config ?? {},
  }));
}

export type ApplyTarget = {
  /** Null for a seed-only role (no database). */
  jobId: string | null;
  slug: string;
  title: string;
  formId: string | null;
  fields: FormFieldDef[];
  /** Last day to apply (Dhaka calendar day), if any. Checked per request, outside the cache. */
  validThrough?: string | null;
};

/**
 * The role and questions behind /careers/<slug>/apply (published roles only). A role with no
 * form, or with an archived one, asks the default questions.
 */
export async function dbApplyTarget(db: Db, slug: string): Promise<ApplyTarget | null> {
  const [job] = await db
    .select({ id: jobs.id, slug: jobs.slug, title: jobs.title, formId: jobs.formId, validThrough: jobs.validThrough })
    .from(jobs)
    .where(and(eq(jobs.slug, slug), eq(jobs.status, "published")))
    .limit(1);
  if (!job) return null;
  if (job.formId) {
    const [form] = await db.select({ id: forms.id }).from(forms).where(and(eq(forms.id, job.formId), eq(forms.status, "active"))).limit(1);
    if (form) return { jobId: job.id, slug: job.slug, title: job.title, formId: form.id, fields: await dbFormFields(db, form.id), validThrough: job.validThrough };
  }
  return { jobId: job.id, slug: job.slug, title: job.title, formId: null, fields: DEFAULT_FIELDS, validThrough: job.validThrough };
}

/** Public, cached read for the apply page (refreshed when a role or form is saved). */
export async function getApplyTarget(slug: string): Promise<ApplyTarget | null> {
  return readContent({
    tag: CONTENT_TAGS.jobs,
    key: ["apply", slug],
    db: (db) => dbApplyTarget(db, slug),
    seed: async () => {
      const job = await getJob(slug);
      return job ? { jobId: null, slug: job.slug, title: job.title, formId: null, fields: DEFAULT_FIELDS, validThrough: job.validThrough ?? null } : null;
    },
  });
}
