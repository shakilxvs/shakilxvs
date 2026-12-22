"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/env";
import { users } from "@/lib/db/schema";
import { siteUrl } from "@/lib/site-url";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { sendEmail } from "@/modules/email";
import { createReviewRequest, remindReviewRequest, ReviewRequestError, revokeReviewRequest } from "./requests";
import { reviewUrl } from "./token";

const id = z.uuid({ error: "Missing id." });

const EMAIL_NOTE: Record<string, string> = {
  sent: "emailed",
  queued: "queued (daily email cap); it goes out soon",
  skipped: "not emailed (email isn't set up): copy the link below and send it yourself",
  duplicate: "already emailed today",
  failed: "not emailed (the email failed): copy the link below and send it yourself",
};

/** The day a link stops working, as the email and the record show it. */
function expiryDay(d: Date) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });
}

async function sendAsk(o: {
  to: string;
  name: string;
  company: string;
  sender: string;
  url: string;
  expiresAt: Date;
  reminder: number;
  clientId: string;
}): Promise<string> {
  try {
    return (
      await sendEmail({
        template: "review-request",
        to: o.to,
        props: {
          name: o.name.split(/\s+/)[0] || undefined,
          company: o.company || undefined,
          senderName: o.sender,
          url: o.url,
          expiresOn: expiryDay(o.expiresAt),
          ...(o.reminder ? { reminder: o.reminder } : {}),
        },
        tags: { client: o.clientId },
      })
    ).status;
  } catch (err) {
    console.error(JSON.stringify({ event: "review.request_email_failed", error: (err as Error).name }));
    return "failed";
  }
}

async function senderName(ctx: Awaited<ReturnType<typeof requireAdmin>>) {
  const [me] = await ctx.db.select({ name: users.name }).from(users).where(eq(users.id, ctx.actorId)).limit(1);
  return me?.name || "The shakilxvs team";
}

/** "Request a review": a personal, single-use link (60 days) to the client's billing email. A new ask replaces an open one. */
export async function requestClientReview(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/clients");
  const parsed = z.object({ clientId: id }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  let created: Awaited<ReturnType<typeof createReviewRequest>>;
  try {
    created = await createReviewRequest(ctx.db, { clientId: parsed.data.clientId, requestedBy: ctx.actorId, secret: env().authSecret });
  } catch (err) {
    if (err instanceof ReviewRequestError) return fail(err.message);
    throw err;
  }
  const { request, token, client } = created;
  const url = reviewUrl(siteUrl(), token);
  const status = await sendAsk({ to: client.email, name: client.name, company: client.company, sender: await senderName(ctx), url, expiresAt: request.expiresAt, reminder: 0, clientId: client.id });
  await auditAdmin(ctx, "review.request", "client", client.id, { requestId: request.id, email: status });
  revalidatePath(`/admin/clients/${client.id}`);
  return ok(`Review request ${EMAIL_NOTE[status] ?? status}. Personal link, works once until ${expiryDay(request.expiresAt)}.`);
}

/** "Send reminder": the same link again. The expiry stays. */
export async function remindClientReview(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/clients");
  const parsed = z.object({ requestId: id }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const r = await remindReviewRequest(ctx.db, parsed.data.requestId, env().authSecret);
  if (!r) return fail("This link is already used, revoked or expired. Request a new review instead.");
  const status = await sendAsk({
    to: r.client.email,
    name: r.client.name,
    company: r.client.company,
    sender: await senderName(ctx),
    url: reviewUrl(siteUrl(), r.token),
    expiresAt: r.request.expiresAt,
    reminder: r.request.reminders,
    clientId: r.client.id,
  });
  await auditAdmin(ctx, "review.remind", "client", r.client.id, { requestId: r.request.id, email: status });
  revalidatePath(`/admin/clients/${r.client.id}`);
  return ok(`Reminder ${EMAIL_NOTE[status] ?? status}.`);
}

/** "Revoke link": the link stops working at once. */
export async function revokeClientReview(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/clients");
  const parsed = z.object({ requestId: id }).safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const row = await revokeReviewRequest(ctx.db, parsed.data.requestId);
  if (!row) return fail("This link is already used, revoked or gone.");
  await auditAdmin(ctx, "review.revoke", "client", row.clientId, { requestId: row.id });
  revalidatePath(`/admin/clients/${row.clientId}`);
  return ok("Review link revoked. It no longer works.");
}
