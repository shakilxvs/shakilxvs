import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import type { Db } from "@/lib/db";
import {
  APPLICATION_STAGES,
  applicationEvents,
  applicationFiles,
  applicationNotes,
  applications,
  forms,
  formFields,
  invites,
  jobs,
  users,
  type ApplicationStage,
} from "@/lib/db/schema";

const UUID = /^[0-9a-f-]{36}$/i;

export type ApplicationFilter = { jobId?: string; stage?: ApplicationStage; q?: string; general?: boolean; archived?: boolean };

function where(f: ApplicationFilter): SQL | undefined {
  const parts: SQL[] = [f.archived ? isNotNull(applications.archivedAt) : isNull(applications.archivedAt)];
  if (f.general) parts.push(isNull(applications.jobId));
  else if (f.jobId && UUID.test(f.jobId)) parts.push(eq(applications.jobId, f.jobId));
  if (f.stage && APPLICATION_STAGES.includes(f.stage)) parts.push(eq(applications.stage, f.stage));
  const q = f.q?.trim().slice(0, 80);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    parts.push(or(ilike(applications.name, like), ilike(applications.email, like), ilike(applications.ref, like))!);
  }
  return and(...parts);
}

export async function adminListApplications(db: Db, f: ApplicationFilter = {}, limit = 300) {
  return db
    .select({
      id: applications.id,
      ref: applications.ref,
      name: applications.name,
      email: applications.email,
      stage: applications.stage,
      rating: applications.rating,
      jobId: applications.jobId,
      jobTitle: applications.jobTitle,
      createdAt: applications.createdAt,
      stageChangedAt: applications.stageChangedAt,
    })
    .from(applications)
    .where(where(f))
    .orderBy(desc(applications.createdAt))
    .limit(limit);
}

/** Applications with their answers for the CSV export (same filters as the list). */
export async function adminExportApplications(db: Db, f: ApplicationFilter = {}, limit = 5000) {
  return db
    .select({
      ref: applications.ref,
      createdAt: applications.createdAt,
      jobTitle: applications.jobTitle,
      stage: applications.stage,
      rating: applications.rating,
      name: applications.name,
      email: applications.email,
      answers: applications.answers,
    })
    .from(applications)
    .where(where(f))
    .orderBy(desc(applications.createdAt))
    .limit(limit);
}

export async function adminCountApplications(db: Db, f: Omit<ApplicationFilter, "stage"> = {}) {
  const rows = await db.select({ stage: applications.stage, n: count() }).from(applications).where(where(f)).groupBy(applications.stage);
  return Object.fromEntries(rows.map((r) => [r.stage, Number(r.n)])) as Partial<Record<ApplicationStage, number>>;
}

/** New applications waiting for a first look (sidebar badge). */
export async function adminCountNewApplications(db: Db) {
  const [row] = await db.select({ n: count() }).from(applications).where(and(eq(applications.stage, "applied"), isNull(applications.archivedAt)));
  return Number(row?.n ?? 0);
}

/** Roles that have applications or are open, for the job filter. */
export async function adminJobOptions(db: Db) {
  return db.select({ id: jobs.id, title: jobs.title, status: jobs.status }).from(jobs).orderBy(asc(jobs.sortOrder), asc(jobs.title));
}

export async function adminGetApplication(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [app] = await db.select().from(applications).where(eq(applications.id, id)).limit(1);
  if (!app) return null;
  const [files, events, notes, invitesRows, job] = await Promise.all([
    db.select().from(applicationFiles).where(eq(applicationFiles.applicationId, id)).orderBy(asc(applicationFiles.createdAt)),
    db
      .select({ e: applicationEvents, actor: users.name })
      .from(applicationEvents)
      .leftJoin(users, eq(users.id, applicationEvents.actorId))
      .where(eq(applicationEvents.applicationId, id))
      .orderBy(asc(applicationEvents.createdAt)),
    db
      .select({ n: applicationNotes, author: users.name })
      .from(applicationNotes)
      .leftJoin(users, eq(users.id, applicationNotes.authorId))
      .where(eq(applicationNotes.applicationId, id))
      .orderBy(desc(applicationNotes.createdAt)),
    db.select().from(invites).where(eq(invites.applicationId, id)).orderBy(desc(invites.createdAt)),
    app.jobId ? db.select({ id: jobs.id, slug: jobs.slug, title: jobs.title }).from(jobs).where(eq(jobs.id, app.jobId)).limit(1) : Promise.resolve([]),
  ]);
  return { app, files, events, notes, invites: invitesRows, job: job[0] ?? null };
}

// ---------------------------------------------------------------- forms

export async function adminListForms(db: Db) {
  const rows = await db.select().from(forms).orderBy(asc(forms.status), asc(forms.name));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [fieldCounts, jobRows] = await Promise.all([
    db.select({ formId: formFields.formId, n: count() }).from(formFields).where(inArray(formFields.formId, ids)).groupBy(formFields.formId),
    db.select({ formId: jobs.formId, title: jobs.title }).from(jobs).where(inArray(jobs.formId, ids)),
  ]);
  return rows.map((r) => ({
    ...r,
    fields: Number(fieldCounts.find((c) => c.formId === r.id)?.n ?? 0),
    jobs: jobRows.filter((j) => j.formId === r.id).map((j) => j.title),
  }));
}

export async function adminGetForm(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [form] = await db.select().from(forms).where(eq(forms.id, id)).limit(1);
  if (!form) return null;
  const fields = await db.select().from(formFields).where(eq(formFields.formId, id)).orderBy(asc(formFields.sortOrder), asc(formFields.createdAt));
  const jobRows = await db.select({ id: jobs.id, title: jobs.title }).from(jobs).where(eq(jobs.formId, id));
  return { form, fields, jobs: jobRows };
}

/** Active forms for the job editor's select. */
export async function adminFormOptions(db: Db) {
  return db.select({ id: forms.id, name: forms.name }).from(forms).where(eq(forms.status, "active")).orderBy(asc(forms.name));
}

/**
 * The builder's "Start from" list: published templates, and every other active form with its
 * questions and the roles using it.
 */
export async function adminCopySources(db: Db) {
  const rows = await db
    .select({ id: forms.id, name: forms.name, template: forms.template })
    .from(forms)
    .where(eq(forms.status, "active"))
    .orderBy(asc(forms.name));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [fieldRows, jobRows] = await Promise.all([
    db.select().from(formFields).where(inArray(formFields.formId, ids)).orderBy(asc(formFields.sortOrder), asc(formFields.createdAt)),
    db.select({ formId: jobs.formId, title: jobs.title }).from(jobs).where(inArray(jobs.formId, ids)).orderBy(asc(jobs.title)),
  ]);
  return rows
    .map((r) => ({
      id: r.id,
      name: r.name,
      template: r.template,
      roles: jobRows.filter((j) => j.formId === r.id).map((j) => j.title),
      fields: fieldRows
        .filter((f) => f.formId === r.id)
        .map((f) => ({ key: f.key, type: f.type, label: f.label, help: f.help, required: f.required, options: f.options ?? [], config: f.config ?? {} })),
    }));
}

/** Start-from entries for the builder: templates by name, other forms by the roles using them (or their name). */
export function copySourceOptions(sources: Awaited<ReturnType<typeof adminCopySources>>, except?: string | null) {
  return sources
    .filter((s) => s.id !== except && s.fields.length)
    .map((s) => ({
      id: s.id,
      kind: s.template ? ("template" as const) : ("role" as const),
      label: s.template || !s.roles.length ? s.name : s.roles.join(", "),
      fields: s.fields,
    }));
}

/** Form templates for Careers → Form templates. */
export async function adminListTemplates(db: Db) {
  return (await adminListForms(db)).filter((f) => f.template);
}
