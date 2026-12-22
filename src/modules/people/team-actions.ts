"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { applications, people, users } from "@/lib/db/schema";
import { siteUrl } from "@/lib/site-url";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { redirect } from "next/navigation";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { CONTENT_TAGS } from "@/modules/content/source";
import { sendEmail } from "@/modules/email";
import { createInvite, revokeInvite } from "./invites";

const id = z.uuid({ error: "Missing id." });

const EMAIL_NOTE: Record<string, string> = {
  sent: "Invite emailed.",
  queued: "Invite email queued (daily cap).",
  skipped: "Email not sent (Resend is not configured): copy the link below.",
  duplicate: "Invite email already sent today.",
  failed: "The invite email failed: copy the link below.",
};

/**
 * "Hire → invite": sends the hired applicant a single-use team invite (72 hours). Any older open
 * invite for the same hire is revoked. The link is shown once here as well, for when email is off.
 */
export async function sendTeamInvite(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  const parsed = z.object({ id, role: z.string().trim().max(80).default("") }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const [app] = await ctx.db.select().from(applications).where(eq(applications.id, parsed.data.id)).limit(1);
  if (!app) return fail("This application no longer exists.");
  if (app.stage !== "hired") return fail("Move the application to Hired first.");

  const role = parsed.data.role || app.jobTitle;
  const { invite, token } = await createInvite(ctx.db, { email: app.email, name: app.name, role, applicationId: app.id, invitedBy: ctx.actorId });
  const url = `${siteUrl()}/join?token=${token}`;
  const [me] = await ctx.db.select({ name: users.name }).from(users).where(eq(users.id, ctx.actorId)).limit(1);

  let status: string;
  try {
    status = (
      await sendEmail({
        template: "team-invite",
        to: app.email,
        props: { name: app.name.split(/\s+/)[0], inviterName: me?.name || "The owner", role, url, expiresInDays: 3 },
        tags: { ref: app.ref },
      })
    ).status;
  } catch (err) {
    status = "failed";
    console.error(JSON.stringify({ event: "invite.email_failed", error: (err as Error).name }));
  }
  await auditAdmin(ctx, "invite.create", "invite", invite.id, { applicationId: app.id, role, email: status });
  revalidatePath(`/admin/applications/${app.id}`);
  return ok(`${EMAIL_NOTE[status] ?? status} Single-use link, valid 72 hours: ${url}`);
}

export async function cancelTeamInvite(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  const parsed = z.object({ inviteId: id }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const row = await revokeInvite(ctx.db, parsed.data.inviteId, ctx.actorId);
  if (!row) return fail("This invite is already used, revoked or gone.");
  await auditAdmin(ctx, "invite.revoke", "invite", row.id, { applicationId: row.applicationId });
  if (row.applicationId) revalidatePath(`/admin/applications/${row.applicationId}`);
  return ok("Invite revoked. The link no longer works.");
}

// ---------------------------------------------------------------- profile approval

/** Puts the member's submitted profile live (and, for a new member, makes them active). */
export async function approveProfile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/people");
  const parsed = z.object({ id, pendingAt: z.iso.datetime().optional() }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const [p] = await ctx.db.select().from(people).where(eq(people.id, parsed.data.id)).limit(1);
  if (!p) return fail("This person no longer exists.");
  // Only a submitted profile, exactly as it was when the review opened: a member's later save
  // (or an unsent draft) must never be published without being seen.
  if (!p.pendingProfile || !p.pendingAt) return fail("There are no changes waiting for approval.");
  if (!parsed.data.pendingAt || new Date(parsed.data.pendingAt).getTime() !== p.pendingAt.getTime()) {
    return fail("The member changed their profile since you opened it. Reload the page to review the latest version.");
  }
  const d = p.pendingProfile;
  const [clash] = await ctx.db.select({ id: people.id }).from(people).where(eq(people.handle, d.handle)).limit(1);
  if (clash && clash.id !== p.id) return fail(`The handle “${d.handle}” is taken. Ask for changes.`);
  const values = {
    name: d.name,
    handle: d.handle,
    role: d.role,
    location: d.location,
    bio: d.bio,
    bioIsDraft: false,
    focus: d.focus,
    focusIsDraft: false,
    socials: d.socials,
    photo: d.photo,
    visibility: d.visibility,
    status: p.status === "pending" ? ("active" as const) : p.status,
    pendingProfile: null,
    pendingAt: null,
    approvedAt: new Date(),
    updatedBy: ctx.actorId,
  };
  const updated = await ctx.db
    .update(people)
    .set(values)
    .where(and(eq(people.id, p.id), eq(people.pendingAt, p.pendingAt)))
    .returning({ id: people.id });
  if (!updated.length) return fail("The member changed their profile since you opened it. Reload the page to review the latest version.");
  await auditAdmin(ctx, "person.approve", "person", p.id, { handle: d.handle, visibility: d.visibility, from: p.status });
  revalidateContent(CONTENT_TAGS.people);
  revalidatePath(`/admin/people/${p.id}`);
  // The review panel (and its form) goes away once approved, so the person page shows the result.
  redirect(`/admin/people/${p.id}?approved=1`);
}

/** Sends the submission back: it stays as the member's draft in the hub, marked "changes requested". */
export async function requestProfileChanges(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/people");
  const parsed = z.object({ id, note: z.string().trim().max(600).default("") }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const [p] = await ctx.db.select().from(people).where(eq(people.id, parsed.data.id)).limit(1);
  if (!p?.pendingProfile) return fail("There are no changes waiting for approval.");
  await ctx.db.update(people).set({ pendingAt: null, reviewNote: parsed.data.note || null }).where(eq(people.id, p.id));
  await auditAdmin(ctx, "person.request_changes", "person", p.id, { note: parsed.data.note });
  revalidatePath(`/admin/people/${p.id}`);
  return ok("Sent back. The member sees your note in the team hub.");
}
