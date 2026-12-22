"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { applications, invites, people } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { redirect } from "next/navigation";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { CONTENT_TAGS } from "@/modules/content/source";
import { revokeInvite } from "./invites";
import { applyLifecycle, LifecycleError, TeamInviteError, type LifecycleAction } from "./lifecycle";
import { notifyProfileApproved } from "./profile-notify";
import { deliverTeamInvite } from "./team-invite";

const id = z.uuid({ error: "Missing id." });

/**
 * "Hire → invite": sends the hired applicant a single-use team invite (72 hours), through the
 * same `deliverTeamInvite` as Admin → Team → Invite member. Any older open invite for the same
 * hire is revoked. The link is shown once here as well, for when email is off.
 */
export async function sendTeamInvite(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  const parsed = z.object({ id, role: z.string().trim().max(80).default("") }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const [app] = await ctx.db.select().from(applications).where(eq(applications.id, parsed.data.id)).limit(1);
  if (!app) return fail("This application no longer exists.");
  if (app.stage !== "hired") return fail("Move the application to Hired first.");

  const role = parsed.data.role || app.jobTitle;
  try {
    const { message } = await deliverTeamInvite(ctx, { email: app.email, name: app.name, role, applicationId: app.id, ref: app.ref });
    revalidatePath(`/admin/applications/${app.id}`);
    revalidatePath("/admin/people");
    return ok(message);
  } catch (err) {
    if (err instanceof TeamInviteError) return fail(err.message);
    throw err;
  }
}

const inviteSchema = z.object({
  name: z.string().trim().min(1, { error: "Add their name." }).max(120),
  email: z.email({ error: "Add a valid email address." }).max(200),
  role: z.string().trim().max(80).default(""),
});

/** Admin → Team → Invite member: a direct invite that needs no job application. */
export async function inviteMember(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/people/invite");
  const parsed = inviteSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const { message, personId } = await deliverTeamInvite(ctx, parsed.data);
    revalidatePath("/admin/people");
    return ok(message, { id: personId });
  } catch (err) {
    if (err instanceof TeamInviteError) return fail("Some fields need a look.", { email: err.message });
    throw err;
  }
}

/** Sends an invited person a fresh link (the old one stops working). */
export async function resendMemberInvite(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/people");
  const parsed = z.object({ id }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const [p] = await ctx.db.select().from(people).where(eq(people.id, parsed.data.id)).limit(1);
  if (!p || p.status !== "invited") return fail("Only an invited person can get a new invite.");
  const [last] = await ctx.db.select().from(invites).where(eq(invites.personId, p.id)).orderBy(desc(invites.createdAt)).limit(1);
  if (!last) return fail("There is no invite for this person. Invite them again from the Team page.");
  try {
    const { message } = await deliverTeamInvite(ctx, { email: last.email, name: p.name, role: p.role, applicationId: last.applicationId });
    revalidatePath(`/admin/people/${p.id}`);
    return ok(message);
  } catch (err) {
    if (err instanceof TeamInviteError) return fail(err.message);
    throw err;
  }
}

const LIFECYCLE_DONE: Record<LifecycleAction, string> = {
  reject: "Rejected. They have no access and the profile is archived.",
  suspend: "Suspended. They were signed out everywhere and can't sign in until you reactivate them.",
  reactivate: "Reactivated. They can sign in to the team hub again.",
  archive: "Archived. They have no access; the profile and history are kept.",
  revoke: "Access revoked.",
};

/** Reject, suspend, reactivate, archive or revoke a member (Admin → Team → a person). */
export async function memberLifecycle(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/people");
  const parsed = z
    .object({ id, intent: z.enum(["reject", "suspend", "reactivate", "archive", "revoke"], { error: "Unknown action." }) })
    .safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const r = await applyLifecycle(ctx.db, { personId: parsed.data.id, action: parsed.data.intent, actorId: ctx.actorId });
    await auditAdmin(ctx, `person.${parsed.data.intent}`, "person", parsed.data.id, r);
  } catch (err) {
    if (err instanceof LifecycleError) return fail(err.message);
    throw err;
  }
  revalidateContent(CONTENT_TAGS.people);
  revalidatePath("/admin/people");
  revalidatePath(`/admin/people/${parsed.data.id}`);
  return ok(LIFECYCLE_DONE[parsed.data.intent]);
}

export async function cancelTeamInvite(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/applications");
  const parsed = z.object({ inviteId: id }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const row = await revokeInvite(ctx.db, parsed.data.inviteId, ctx.actorId);
  if (!row) return fail("This invite is already used, revoked or gone.");
  await auditAdmin(ctx, "invite.revoke", "invite", row.id, { applicationId: row.applicationId, personId: row.personId });
  if (row.applicationId) revalidatePath(`/admin/applications/${row.applicationId}`);
  if (row.personId) revalidatePath(`/admin/people/${row.personId}`);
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
    // A draft from before these fields existed leaves the live values as they are.
    ...(d.skills ? { skills: d.skills } : {}),
    ...(d.technologies ? { technologies: d.technologies } : {}),
    ...(d.experience ? { experience: d.experience } : {}),
    ...(d.projects ? { projects: d.projects } : {}),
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
  await notifyProfileApproved(
    ctx.db,
    { id: p.id, userId: p.userId, name: d.name, handle: d.handle, visibility: d.visibility },
    { firstApproval: !p.approvedAt, approverId: ctx.actorId },
  );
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
