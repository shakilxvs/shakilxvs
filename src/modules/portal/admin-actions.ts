"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { users } from "@/lib/db/schema";
import { siteUrl } from "@/lib/site-url";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { sendEmail } from "@/modules/email";
import { revalidateContent } from "@/modules/admin/revalidate";
import { CONTENT_TAGS } from "@/modules/content/source";
import { createClientInvite, PortalInviteError, removePortalAccess, revokeClientInvite, setClientProjects } from "./invites";

const id = z.uuid({ error: "Missing id." });

const EMAIL_NOTE: Record<string, string> = {
  sent: "Portal invite emailed.",
  queued: "Portal invite email queued (daily cap).",
  skipped: "Email not sent (Resend is not configured): copy the link below.",
  duplicate: "Portal invite email already sent today.",
  failed: "The invite email failed: copy the link below.",
};

/**
 * "Invite to portal": a single-use link (72 hours) to the client's billing email. Accepting it
 * makes or links their passwordless account. The link is shown once here too, for when email is off.
 */
export async function inviteClientToPortal(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/clients");
  const parsed = z.object({ clientId: id }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  let created: Awaited<ReturnType<typeof createClientInvite>>;
  try {
    created = await createClientInvite(ctx.db, { clientId: parsed.data.clientId, invitedBy: ctx.actorId });
  } catch (err) {
    if (err instanceof PortalInviteError) return fail(err.message);
    throw err;
  }
  const { invite, token, client } = created;
  const url = `${siteUrl()}/join/client?token=${token}`;
  const [me] = await ctx.db.select({ name: users.name }).from(users).where(eq(users.id, ctx.actorId)).limit(1);

  let status: string;
  try {
    status = (
      await sendEmail({
        template: "portal-invite",
        to: client.email,
        props: { name: client.name.split(/\s+/)[0], inviterName: me?.name || "The owner", company: client.company, url, expiresInDays: 3 },
        tags: { client: client.id },
      })
    ).status;
  } catch (err) {
    status = "failed";
    console.error(JSON.stringify({ event: "portal.invite_email_failed", error: (err as Error).name }));
  }
  await auditAdmin(ctx, "portal.invite", "client", client.id, { inviteId: invite.id, email: status });
  revalidatePath(`/admin/clients/${client.id}`);
  return ok(`${EMAIL_NOTE[status] ?? status} Single-use link, valid 72 hours: ${url}`);
}

export async function revokePortalInvite(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/clients");
  const parsed = z.object({ inviteId: id }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const row = await revokeClientInvite(ctx.db, parsed.data.inviteId);
  if (!row) return fail("This invite is already used, revoked or gone.");
  await auditAdmin(ctx, "portal.invite_revoke", "client", row.clientId, { inviteId: row.id });
  revalidatePath(`/admin/clients/${row.clientId}`);
  return ok("Invite revoked. The link no longer works.");
}

export async function removeClientPortalAccess(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/clients");
  const parsed = z.object({ clientId: id }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const done = await removePortalAccess(ctx.db, parsed.data.clientId);
  if (!done) return fail("This client has no portal account.");
  await auditAdmin(ctx, "portal.access_remove", "client", parsed.data.clientId, done);
  // The client role may be gone: the public "Client login" link (people tag) may now hide.
  if (done.roleRemoved) revalidateContent(CONTENT_TAGS.people);
  revalidatePath(`/admin/clients/${parsed.data.clientId}`);
  return ok("Portal access removed. They can no longer see this client's invoices or projects.");
}

export async function saveClientProjects(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/clients");
  const parsed = z.object({ clientId: id, projectIds: z.array(id).max(200) }).safeParse({ clientId: fd.get("clientId"), projectIds: fd.getAll("projectIds") });
  if (!parsed.success) return zodFail(parsed.error);
  await setClientProjects(ctx.db, parsed.data.clientId, parsed.data.projectIds);
  await auditAdmin(ctx, "portal.projects", "client", parsed.data.clientId, { projects: parsed.data.projectIds.length });
  revalidatePath(`/admin/clients/${parsed.data.clientId}`);
  return ok("Saved. The client sees these projects in their portal.");
}
