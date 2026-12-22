"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { APPLICATION_STAGES, applicationEvents, applicationNotes, applications } from "@/lib/db/schema";
import { SITE } from "@/lib/site";
import { requireAdmin, type AdminContext } from "@/modules/admin/context";
import { checkbox, formObject } from "@/modules/admin/form-data";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { sendEmail, type SendEmailInput } from "@/modules/email";
import { canMove, STAGE_LABELS, statusEmailFor } from "./stages";

const id = z.uuid({ error: "Missing application." });

async function load(ctx: AdminContext, appId: string) {
  const [row] = await ctx.db.select().from(applications).where(eq(applications.id, appId)).limit(1);
  return row;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** Sends one email and records it on the timeline. Never throws: the stage change already happened. */
async function emailApplicant(ctx: AdminContext, appId: string, input: SendEmailInput): Promise<string> {
  let status: string;
  try {
    status = (await sendEmail(input)).status;
  } catch (err) {
    status = "failed";
    console.error(JSON.stringify({ event: "application.email_failed", template: input.template, error: (err as Error).name }));
  }
  await ctx.db.insert(applicationEvents).values({ applicationId: appId, actorId: ctx.actorId, type: "email", data: { template: input.template, status } });
  return status;
}

const EMAIL_NOTE: Record<string, string> = {
  sent: "Email sent.",
  queued: "Email queued (daily cap).",
  skipped: "Email not sent: Resend is not configured.",
  duplicate: "Email already sent today.",
  failed: "The email failed to send.",
};

const refresh = (appId: string) => {
  revalidatePath("/admin/applications");
  revalidatePath(`/admin/applications/${appId}`);
};

// ---------------------------------------------------------------- stage

const moveSchema = z.object({
  id,
  to: z.enum(APPLICATION_STAGES, { error: "Pick a stage." }),
  notify: checkbox,
  note: z.string().trim().max(600).default(""),
});

/** Moves an application to another stage (rules in ./stages), optionally emailing the applicant. */
export async function moveApplication(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  const parsed = moveSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id: appId, to, notify, note } = parsed.data;
  const app = await load(ctx, appId);
  if (!app) return fail("This application no longer exists.");
  const check = canMove(app.stage, to, app.previousStage);
  if (!check.ok) return fail(check.reason);

  const closing = to === "rejected" || to === "withdrawn";
  const restoring = app.stage === "rejected" || app.stage === "withdrawn";
  await ctx.db
    .update(applications)
    .set({
      stage: to,
      previousStage: closing && !restoring ? app.stage : restoring && !closing ? null : app.previousStage,
      stageChangedAt: new Date(),
    })
    .where(eq(applications.id, appId));
  await ctx.db.insert(applicationEvents).values({ applicationId: appId, actorId: ctx.actorId, type: "stage", fromStage: app.stage, toStage: to });
  await auditAdmin(ctx, "application.stage", "application", appId, { from: app.stage, to });

  let mail = "";
  const status = statusEmailFor(to);
  if (notify && status) {
    const sent = await emailApplicant(ctx, appId, {
      template: "application-status",
      to: app.email,
      props: { name: firstName(app.name), role: app.jobTitle, status, ...(note ? { note } : {}) },
      tags: { ref: app.ref },
    });
    mail = ` ${EMAIL_NOTE[sent] ?? ""}`;
  }
  refresh(appId);
  return ok(`Moved to ${STAGE_LABELS[to]}.${mail}`);
}

// ---------------------------------------------------------------- notes and rating

const noteSchema = z.object({ id, body: z.string().trim().min(1, { error: "Write a note first." }).max(4000) });

/** Adds a private note (never shown to the applicant). */
export async function addApplicationNote(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  const parsed = noteSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  if (!(await load(ctx, parsed.data.id))) return fail("This application no longer exists.");
  const [note] = await ctx.db
    .insert(applicationNotes)
    .values({ applicationId: parsed.data.id, authorId: ctx.actorId, body: parsed.data.body })
    .returning({ id: applicationNotes.id });
  await ctx.db.insert(applicationEvents).values({ applicationId: parsed.data.id, actorId: ctx.actorId, type: "note", data: { noteId: note.id } });
  await auditAdmin(ctx, "application.note", "application", parsed.data.id, { noteId: note.id });
  refresh(parsed.data.id);
  return ok("Note added.");
}

const rateSchema = z.object({
  id,
  rating: z
    .string()
    .default("")
    .refine((s) => s === "" || /^[1-5]$/.test(s), { error: "Rate from 1 to 5." })
    .transform((s) => (s ? Number(s) : null)),
});

export async function rateApplication(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  const parsed = rateSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const app = await load(ctx, parsed.data.id);
  if (!app) return fail("This application no longer exists.");
  await ctx.db.update(applications).set({ rating: parsed.data.rating }).where(eq(applications.id, app.id));
  await ctx.db.insert(applicationEvents).values({ applicationId: app.id, actorId: ctx.actorId, type: "rating", data: { from: app.rating, to: parsed.data.rating } });
  await auditAdmin(ctx, "application.rating", "application", app.id, { from: app.rating, to: parsed.data.rating });
  refresh(app.id);
  return ok(parsed.data.rating ? `Rated ${parsed.data.rating} of 5.` : "Rating cleared.");
}

// ---------------------------------------------------------------- interview and offer emails

const link = z
  .string()
  .trim()
  .max(500)
  .refine((s) => s === "" || /^(https:\/\/|mailto:)\S+$/.test(s), { error: "Use a full https:// or mailto: link." });

const interviewSchema = z.object({
  id,
  when: z.string().trim().min(3, { error: "Add the date and time, with the time zone." }).max(120),
  durationMinutes: z.coerce.number().int().min(10, { error: "10 minutes or more." }).max(480),
  format: z.enum(["video", "phone", "in-person"], { error: "Pick a format." }),
  where: z.string().trim().max(200).default(""),
  interviewer: z.string().trim().max(120).default(""),
  confirmUrl: link.default(""),
});

/** Emails the interview invite. The application must be in the Interview stage. */
export async function sendInterviewInvite(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  const parsed = interviewSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const app = await load(ctx, v.id);
  if (!app) return fail("This application no longer exists.");
  if (app.stage !== "interview") return fail("Move the application to Interview first.");
  const confirmUrl = v.confirmUrl || `mailto:${SITE.email}?subject=${encodeURIComponent(`Interview ${app.ref}`)}`;
  const sent = await emailApplicant(ctx, app.id, {
    template: "interview-invite",
    to: app.email,
    props: {
      name: firstName(app.name),
      role: app.jobTitle,
      when: v.when,
      durationMinutes: v.durationMinutes,
      format: v.format,
      ...(v.where ? { where: v.where } : {}),
      ...(v.interviewer ? { interviewer: v.interviewer } : {}),
      confirmUrl,
    },
    replyTo: SITE.email,
    tags: { ref: app.ref },
  });
  await auditAdmin(ctx, "application.interview_invite", "application", app.id, { when: v.when, format: v.format, status: sent });
  refresh(app.id);
  return sent === "failed" ? fail(EMAIL_NOTE.failed) : ok(`Interview invite: ${EMAIL_NOTE[sent] ?? sent}`);
}

const offerSchema = z.object({
  id,
  respondBy: z.string().trim().min(3, { error: "Add the reply-by date." }).max(60),
  url: z
    .string()
    .trim()
    .max(500)
    .regex(/^https:\/\/\S+$/, { error: "Add the https:// link to the offer letter." }),
  startDate: z.string().trim().max(60).default(""),
  compensation: z.string().trim().max(120).default(""),
  engagement: z.string().trim().max(120).default(""),
});

/** Emails the offer summary with a link to the full letter. The application must be in the Offer stage. */
export async function sendOffer(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  const parsed = offerSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const app = await load(ctx, v.id);
  if (!app) return fail("This application no longer exists.");
  if (app.stage !== "offer") return fail("Move the application to Offer first.");
  const sent = await emailApplicant(ctx, app.id, {
    template: "offer",
    to: app.email,
    props: {
      name: firstName(app.name),
      role: app.jobTitle,
      respondBy: v.respondBy,
      url: v.url,
      ...(v.startDate ? { startDate: v.startDate } : {}),
      ...(v.compensation ? { compensation: v.compensation } : {}),
      ...(v.engagement ? { engagement: v.engagement } : {}),
    },
    replyTo: SITE.email,
    tags: { ref: app.ref },
  });
  // The compensation stays out of the audit diff.
  await auditAdmin(ctx, "application.offer", "application", app.id, { respondBy: v.respondBy, status: sent });
  refresh(app.id);
  return sent === "failed" ? fail(EMAIL_NOTE.failed) : ok(`Offer: ${EMAIL_NOTE[sent] ?? sent}`);
}

/** Hides an application everywhere (kept in history). */
export async function archiveApplication(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  const parsed = z.object({ id }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const app = await load(ctx, parsed.data.id);
  if (!app) return fail("This application no longer exists.");
  await ctx.db.update(applications).set({ archivedAt: new Date() }).where(eq(applications.id, app.id));
  await auditAdmin(ctx, "application.archive", "application", app.id);
  refresh(app.id);
  // Redirect on the server: the refreshed page swaps this form for Restore and Delete, so a
  // client-side redirect from the form would never run.
  redirect("/admin/applications");
}
