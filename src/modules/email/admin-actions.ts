"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { env } from "@/env";
import { siteUrl } from "@/lib/site-url";
import { requireAdmin, type AdminContext } from "@/modules/admin/context";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { composeSchema, broadcastSchema, idSchema, suppressSchema, testSchema } from "./admin-schema";
import { RECIPIENT_LABELS, resolveRecipient } from "./audiences";
import { BroadcastError, cancelBroadcast, queueBroadcast, saveBroadcastDraft, type Actor } from "./broadcasts";
import { drainEmailQueue, getEmailSender, replyToAddress, sendEmail, type SendEmailInput, type SendResult } from "./index";
import { getSuppression, removeSuppression, suppressAddress } from "./suppressions";
import { isTemplateName, TEMPLATES } from "./templates";
import { testRecipient } from "./tokens";

/**
 * Email center actions. Each starts with requireAdmin() (admin role + ADMIN_EMAILS + TOTP),
 * validates with Zod and writes an audit_log row for every send, broadcast and suppression.
 */

const actor = (ctx: AdminContext): Actor => ({ db: ctx.db, actorId: ctx.actorId, ip: ctx.ip, userAgent: ctx.userAgent });

function refresh() {
  revalidatePath("/admin/email", "layout");
}

function describe(r: SendResult): string {
  switch (r.status) {
    case "sent":
      return "Sent.";
    case "queued":
      return "Queued: today's limit is reached, so it goes out with the next queue run.";
    case "skipped":
      return "Logged but not sent: RESEND_API_KEY isn't set on this deployment.";
    case "suppressed":
      return `Not sent: this address is suppressed (${r.reason}).`;
    case "duplicate":
      return "Already sent in the last 24 hours, so it wasn't sent again.";
  }
}

const sendStatus = (r: SendResult) => r.status;

/** "Send test to me": only to the signed-in admin, and only if that address is on ADMIN_EMAILS. */
export async function sendTestEmail(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/templates");
  const parsed = testSchema.safeParse({ template: fd.get("template") });
  if (!parsed.success || !isTemplateName(parsed.data.template)) return fail("Unknown template.");
  const to = testRecipient(ctx.email, env().ADMIN_EMAILS);
  if (!to) return fail("Tests only go to an address on ADMIN_EMAILS.");
  const name = parsed.data.template;
  // `name` is the whole template union; past 25 members TS can't match it to SendEmailInput's
  // per-template variants, so assert it (props are each template's own PreviewProps).
  const r = await sendEmail({
    template: name,
    to,
    props: TEMPLATES[name].component.PreviewProps as never,
    tags: { kind: "test" },
    idempotencyKey: `test/${name}/${Date.now()}`,
  } as SendEmailInput);
  await auditAdmin(ctx, "email.test", "email_template", name, { status: sendStatus(r) });
  refresh();
  return r.status === "sent" ? ok(`Test sent to ${to}. It counts toward today's limit.`) : ok(describe(r));
}

/** Sends queued mail now, within the daily cap (same as the nightly cron). */
export async function drainQueueNow(): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email");
  if (!getEmailSender().hasTransport) return fail("Nothing can be sent: RESEND_API_KEY isn't set on this deployment.");
  const r = await drainEmailQueue({ max: 50 });
  await auditAdmin(ctx, "email.drain", "email_queue", "manual", r);
  refresh();
  const parts = [`${r.sent} sent`];
  if (r.waiting) parts.push(`${r.waiting} waiting for tomorrow's allowance`);
  if (r.suppressed) parts.push(`${r.suppressed} dropped (suppressed)`);
  if (r.failed) parts.push(`${r.failed} failed`);
  return ok(`Queue run: ${parts.join(", ")}.`);
}

/** One email to one existing record (client, inquiry contact, applicant, team member). */
export async function composeSend(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/compose");
  const parsed = composeSchema.safeParse({
    kind: fd.get("kind"),
    recipientId: fd.get("recipientId"),
    subject: fd.get("subject"),
    body: fd.get("body"),
    ctaLabel: fd.get("ctaLabel") ?? "",
    ctaUrl: fd.get("ctaUrl") ?? "",
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const who = await resolveRecipient(ctx.db, v.kind, v.recipientId);
  if (!who) return fail("That record no longer exists.", { recipientId: "Choose a recipient." });
  const firstLine = v.body.split("\n").find((l) => l.trim())?.replace(/[*_`#>[\]]/g, "").trim() ?? v.subject;
  const r = await sendEmail({
    template: "announcement",
    to: who.email,
    props: {
      heading: v.subject,
      preview: firstLine.slice(0, 140),
      markdown: v.body,
      cta: v.ctaLabel && v.ctaUrl ? { label: v.ctaLabel, url: v.ctaUrl } : undefined,
    },
    replyTo: replyToAddress(),
    tags: { kind: "direct", recipient: v.kind },
  });
  await auditAdmin(ctx, "email.compose", v.kind, v.recipientId, { subject: v.subject, status: sendStatus(r) });
  refresh();
  if (r.status === "sent") return ok(`Sent to ${who.name} (${RECIPIENT_LABELS[v.kind].toLowerCase()}). Replies go to ${replyToAddress()}.`);
  return r.status === "suppressed" ? fail(describe(r)) : ok(describe(r));
}

// ---------------------------------------------------------------- broadcasts

function broadcastInput(fd: FormData) {
  return broadcastSchema.safeParse({
    id: fd.get("id") ?? "",
    subject: fd.get("subject"),
    preview: fd.get("preview") ?? "",
    bodyMarkdown: fd.get("bodyMarkdown"),
    ctaLabel: fd.get("ctaLabel") ?? "",
    ctaUrl: fd.get("ctaUrl") ?? "",
    audiences: fd.getAll("audiences").map(String),
  });
}

const isState = (r: object): r is ActionState => "status" in r;

async function runBroadcast<T>(fn: () => Promise<T>): Promise<T | ActionState> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof BroadcastError) return fail(err.message);
    throw err;
  }
}

export async function saveBroadcast(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/broadcasts");
  const parsed = broadcastInput(fd);
  if (!parsed.success) return zodFail(parsed.error);
  const { id, ...input } = parsed.data;
  return runBroadcast(async () => {
    const saved = await saveBroadcastDraft(actor(ctx), id || undefined, input);
    refresh();
    return id ? ok("Draft saved.") : ok("Draft created.", { id: saved, redirectTo: `/admin/email/broadcasts/${saved}` });
  });
}

export async function sendBroadcast(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/broadcasts");
  const parsed = idSchema.safeParse({ id: fd.get("id") });
  if (!parsed.success) return fail("Unknown broadcast.");
  return runBroadcast(async () => {
    const e = env();
    const r = await queueBroadcast(actor(ctx), parsed.data.id, {
      sender: getEmailSender(),
      secret: e.authSecret,
      origin: siteUrl(),
      replyTo: replyToAddress(),
    });
    refresh();
    return r;
  }).then((r) =>
    // The page switches from the draft editor to the delivery view (the form is gone), so the
    // result travels in the URL. redirect() throws, so it stays outside runBroadcast's catch.
    isState(r) ? r : redirect(`/admin/email/broadcasts/${parsed.data.id}?queued=${r.queued}&skipped=${r.skipped}`),
  );
}

export async function cancelBroadcastAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/broadcasts");
  const parsed = idSchema.safeParse({ id: fd.get("id") });
  if (!parsed.success) return fail("Unknown broadcast.");
  return runBroadcast(async () => {
    const removed = await cancelBroadcast(actor(ctx), parsed.data.id);
    refresh();
    return { removed };
  }).then((r) => (isState(r) ? r : redirect(`/admin/email/broadcasts/${parsed.data.id}?cancelled=${r.removed}`)));
}

// ---------------------------------------------------------------- suppressions

export async function suppressManual(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/suppressions");
  const parsed = suppressSchema.safeParse({ email: String(fd.get("email") ?? "").trim(), note: fd.get("note") ?? "" });
  if (!parsed.success) return zodFail(parsed.error);
  const r = await suppressAddress(ctx.db, env().authSecret, {
    address: parsed.data.email,
    reason: "manual",
    note: parsed.data.note,
    createdBy: ctx.actorId,
  });
  await auditAdmin(ctx, "email.suppress", "email_suppression", r.id, { reason: "manual", created: r.created });
  refresh();
  return ok(r.created ? "Suppressed. Only sign-in and security mail will reach this address." : "That address was already suppressed.");
}

export async function unsuppress(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/suppressions");
  const parsed = idSchema.safeParse({ id: fd.get("id") });
  if (!parsed.success) return fail("Unknown entry.");
  const row = await getSuppression(ctx.db, parsed.data.id);
  if (!row) return fail("That entry is already gone.");
  // Only the person can undo an unsubscribe (by signing up again): consent isn't ours to give.
  if (row.reason === "unsubscribed") return fail("They unsubscribed themselves. Only they can opt back in, by signing up again.");
  const removed = await removeSuppression(ctx.db, parsed.data.id);
  await auditAdmin(ctx, "email.unsuppress", "email_suppression", parsed.data.id, { reason: removed?.reason, hint: removed?.hint });
  refresh();
  // The row (and its form) is gone after this, so the page shows the confirmation.
  redirect("/admin/email/suppressions?removed=1");
}
