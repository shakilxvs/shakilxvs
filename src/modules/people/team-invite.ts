import "server-only";
import { eq } from "drizzle-orm";
import { applications, users } from "@/lib/db/schema";
import { siteUrl } from "@/lib/site-url";
import type { AdminContext } from "@/modules/admin/context";
import { auditAdmin } from "@/modules/admin/write";
import { sendEmail } from "@/modules/email";
import { env } from "@/env";
import { inviteTeamMember, type TeamInviteInput } from "./lifecycle";

export const INVITE_EMAIL_NOTE: Record<string, string> = {
  sent: "Invite emailed.",
  queued: "Invite email queued (daily cap).",
  skipped: "Email not sent (Resend is not configured): copy the link below.",
  duplicate: "Invite email already sent today.",
  failed: "The invite email failed: copy the link below.",
};

/**
 * Invite + email + audit, for admin server actions (Admin → Team → Invite member, and the
 * careers "Hire" step). Throws TeamInviteError for an owner address or an existing account.
 * Returns the /join link (shown once in admin, for when email is off) and the email status.
 */
/** The application's reference (AP-…), for the hire email; undefined if it is gone. */
async function applicationRef(ctx: AdminContext, id: string): Promise<string | undefined> {
  const [row] = await ctx.db.select({ ref: applications.ref }).from(applications).where(eq(applications.id, id)).limit(1);
  return row?.ref;
}

export async function deliverTeamInvite(
  ctx: AdminContext,
  input: Omit<TeamInviteInput, "invitedBy" | "adminEmails"> & { ref?: string },
) {
  const { invite, token, personId } = await inviteTeamMember(ctx.db, { ...input, invitedBy: ctx.actorId, adminEmails: env().ADMIN_EMAILS });
  const url = `${siteUrl()}/join?token=${token}`;
  const [me] = await ctx.db.select({ name: users.name }).from(users).where(eq(users.id, ctx.actorId)).limit(1);
  let status: string;
  try {
    status = (
      await sendEmail({
        template: "team-invite",
        to: invite.email,
        props: {
          name: invite.name.split(/\s+/)[0],
          inviterName: me?.name || "The owner",
          role: invite.role,
          url,
          expiresInDays: 3,
          // An invite that follows a hire (or a resend of one) congratulates them first.
          ...(input.applicationId ? { hired: { ref: input.ref ?? (await applicationRef(ctx, input.applicationId)) } } : {}),
        },
        tags: input.ref ? { ref: input.ref } : undefined,
      })
    ).status;
  } catch (err) {
    status = "failed";
    console.error(JSON.stringify({ event: "invite.email_failed", error: (err as Error).name }));
  }
  await auditAdmin(ctx, "invite.create", "invite", invite.id, { personId, applicationId: input.applicationId ?? null, role: invite.role, email: status });
  return { invite, personId, url, emailStatus: status, message: `${INVITE_EMAIL_NOTE[status] ?? status} Single-use link, valid 72 hours: ${url}` };
}
