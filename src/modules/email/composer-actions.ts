"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { env } from "@/env";
import { requireAdmin } from "@/modules/admin/context";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin } from "@/modules/admin/write";
import { composeFormSchema, signatureFormSchema, templateFormSchema } from "./composer-schema";
import {
  deleteComposition,
  deleteSignature,
  getComposition,
  getSignature,
  makeDefaultSignature,
  markCancelled,
  markScheduled,
  resolveAttachments,
  saveComposition,
  saveSignature,
  toEmailSignature,
} from "./composer";
import { cancelScheduledEmail, renderEmail, replyToAddress, sendEmail, type SendResult } from "./index";
import { previewDoc } from "./preview";
import { firstLine, parseRichBody } from "./rich";
import { EmailInputError } from "./send";
import { testRecipient } from "./tokens";
import type { Db } from "@/lib/db/client";

/**
 * Composer, saved templates and signatures. Every action starts with requireAdmin() (admin role +
 * ADMIN_EMAILS + TOTP), validates with Zod and writes audit_log for sends and changes.
 */

function refresh() {
  revalidatePath("/admin/email", "layout");
}

const formObject = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string"));

async function signatureFor(db: Db, id: string) {
  if (!id) return null;
  const row = await getSignature(db, id);
  return row ? toEmailSignature(row) : null;
}

function describe(r: SendResult, people: number): string {
  const skipped = "skippedRecipients" in r && r.skippedRecipients ? ` ${r.skippedRecipients} suppressed address${r.skippedRecipients === 1 ? " was" : "es were"} left out.` : "";
  switch (r.status) {
    case "sent":
      return `Sent to ${people} ${people === 1 ? "person" : "people"}.${skipped}`;
    case "scheduled":
      return `Scheduled.${skipped}`;
    case "queued":
      return `Queued: today's limit is reached, so it goes out with the next queue run.${skipped}`;
    case "skipped":
      return "Logged but not sent: RESEND_API_KEY isn't set on this deployment.";
    case "suppressed":
      return `Not sent: the address is suppressed (${r.reason}).`;
    case "duplicate":
      return "The same email went to the same people in the last 24 hours, so it wasn't sent again.";
  }
}

/** Save, send now, schedule or send a test, depending on the button pressed (intent). */
export async function composeAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/compose");
  const parsed = composeFormSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const files = await resolveAttachments(ctx.db, parsed.data.attachments);
  if (!files.ok) return fail(files.message, { attachments: files.message });
  const v = { ...parsed.data, attachments: files.files };
  const signature = v.signatureId ? await signatureFor(ctx.db, v.signatureId) : null;
  if (v.signatureId && !signature) return fail("That signature was deleted. Choose another.", { signatureId: "Choose a signature." });

  const draftInput = {
    subject: v.subject,
    preheader: v.preheader,
    toList: v.to,
    ccList: v.cc,
    bccList: v.bcc,
    body: v.body,
    signatureId: v.signatureId || null,
    attachments: v.attachments,
  };

  if (v.intent === "save") {
    const id = await saveComposition(ctx.db, ctx.actorId, "draft", v.id || null, draftInput);
    if (!id) return fail("That draft was sent or deleted in the meantime.");
    await auditAdmin(ctx, v.id ? "email.draft.update" : "email.draft.create", "email_composition", id);
    refresh();
    return v.id ? ok("Draft saved.") : ok("Draft saved.", { id, redirectTo: `/admin/email/compose?draft=${id}` });
  }

  const props = { subject: v.subject, preheader: v.preheader || firstLine(v.body), blocks: v.body, signature };

  if (v.intent === "test") {
    const to = testRecipient(ctx.email, env().ADMIN_EMAILS);
    if (!to) return fail("Tests only go to an address on ADMIN_EMAILS.");
    const r = await sendEmail({
      template: "compose",
      to,
      props: { ...props, subject: `[Test] ${v.subject}` },
      attachments: v.attachments,
      replyTo: replyToAddress(),
      tags: { kind: "test" },
      idempotencyKey: `test/compose/${randomUUID()}`,
    });
    await auditAdmin(ctx, "email.test", "email_template", "compose", { status: r.status });
    refresh();
    return r.status === "sent" ? ok(`Test sent to ${to}. It counts toward today's limit.`) : ok(describe(r, 1));
  }

  const scheduledAt = v.intent === "schedule" ? new Date(v.scheduledFor) : undefined;
  let r: SendResult;
  try {
    r = await sendEmail({
      template: "compose",
      to: v.to,
      cc: v.cc,
      bcc: v.bcc,
      props,
      attachments: v.attachments,
      scheduledAt,
      replyTo: replyToAddress(),
      tags: { kind: "compose" },
    });
  } catch (err) {
    if (err instanceof EmailInputError) return fail(`Check the ${err.message.replace(/^Invalid email /, "")}.`);
    throw err;
  }
  const people = v.to.length + v.cc.length + v.bcc.length;
  await auditAdmin(ctx, v.intent === "schedule" ? "email.schedule" : "email.compose", "email", v.id || "new", {
    subject: v.subject,
    recipients: people,
    attachments: v.attachments.length,
    scheduledFor: scheduledAt?.toISOString(),
    status: r.status,
  });
  if (r.status === "suppressed") return fail(describe(r, people));

  if (r.status === "scheduled") {
    const id = v.id || (await saveComposition(ctx.db, ctx.actorId, "draft", null, draftInput));
    if (id) {
      await saveComposition(ctx.db, ctx.actorId, "draft", id, draftInput);
      await markScheduled(ctx.db, id, r.id, scheduledAt!);
    }
  } else if (v.id && r.status !== "duplicate") {
    await deleteComposition(ctx.db, v.id, "draft");
  }
  refresh();
  if (r.status === "sent" || r.status === "scheduled" || r.status === "queued") {
    const msg = r.status === "scheduled" ? `scheduled=${encodeURIComponent(scheduledAt!.toISOString())}` : `sent=${people}`;
    redirect(`/admin/email/compose?${msg}${"skippedRecipients" in r && r.skippedRecipients ? `&skipped=${r.skippedRecipients}` : ""}${r.status === "queued" ? "&queued=1" : ""}`);
  }
  return ok(describe(r, people));
}

/** Live preview: the email exactly as it would be rendered, ready for a sandboxed iframe. */
export async function previewCompose(input: {
  subject: string;
  preheader: string;
  body: string;
  signatureId: string;
  scheme: "light" | "dark";
  device: "desktop" | "mobile";
}): Promise<{ ok: true; html: string; preheader: string } | { ok: false; message: string }> {
  const ctx = await requireAdmin("/admin/email/compose");
  const parsed = parseRichBody(input.body);
  if (!parsed.ok) return { ok: false, message: parsed.message };
  const signature = /^[0-9a-f-]{36}$/i.test(input.signatureId) ? await signatureFor(ctx.db, input.signatureId) : null;
  const preheader = String(input.preheader ?? "").slice(0, 200) || firstLine(parsed.blocks);
  const rendered = await renderEmail("compose", { subject: String(input.subject ?? "").slice(0, 200), preheader, blocks: parsed.blocks, signature });
  return {
    ok: true,
    html: previewDoc(rendered.html, input.scheme === "dark" ? "dark" : "light", input.device === "mobile" ? "mobile" : "desktop"),
    preheader,
  };
}

export async function deleteDraftAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/compose");
  const id = String(fd.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Unknown draft.");
  const gone = await deleteComposition(ctx.db, id, "draft");
  if (gone) await auditAdmin(ctx, "email.draft.delete", "email_composition", id);
  refresh();
  redirect("/admin/email/compose?deleted=1");
}

export async function cancelScheduledAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/compose");
  const id = String(fd.get("id") ?? "");
  const row = /^[0-9a-f-]{36}$/i.test(id) ? await getComposition(ctx.db, id, "draft") : null;
  if (!row || row.state !== "scheduled" || !row.providerMessageId) return fail("That email isn't scheduled any more.");
  if (row.scheduledFor && row.scheduledFor.getTime() <= Date.now()) return fail("Too late: it has already gone out.");
  const cancelled = await cancelScheduledEmail(row.providerMessageId);
  if (!cancelled) return fail("Resend couldn't cancel it. It may already be on its way.");
  await markCancelled(ctx.db, id);
  await auditAdmin(ctx, "email.schedule.cancel", "email_composition", id);
  refresh();
  // The row leaves the Scheduled list, taking its form's message with it: say it on the page.
  redirect("/admin/email/compose?cancelled=1");
}

// ---------------------------------------------------------------- saved templates

export async function saveTemplateAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/templates");
  const parsed = templateFormSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  if (v.signatureId && !(await getSignature(ctx.db, v.signatureId))) return fail("That signature was deleted.", { signatureId: "Choose another." });
  const id = await saveComposition(ctx.db, ctx.actorId, "template", v.id || null, {
    name: v.name,
    subject: v.subject,
    preheader: v.preheader,
    body: v.body,
    signatureId: v.signatureId || null,
  });
  if (!id) return fail("That template was deleted in the meantime.");
  await auditAdmin(ctx, v.id ? "email.template.update" : "email.template.create", "email_composition", id, { name: v.name });
  refresh();
  return v.id ? ok("Template saved.") : ok("Template saved.", { id, redirectTo: `/admin/email/templates?mine=${id}` });
}

export async function deleteTemplateAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/templates");
  const id = String(fd.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Unknown template.");
  if (await deleteComposition(ctx.db, id, "template")) await auditAdmin(ctx, "email.template.delete", "email_composition", id);
  refresh();
  redirect("/admin/email/templates?mine=new&deleted=1");
}

// ---------------------------------------------------------------- signatures

export async function saveSignatureAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/signatures");
  const parsed = signatureFormSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  let id: string;
  try {
    id = await saveSignature(ctx.db, ctx.actorId, parsed.data);
  } catch (err) {
    if ((err as Error).message === "not_found") return fail("That signature was deleted in the meantime.");
    throw err;
  }
  await auditAdmin(ctx, parsed.data.id ? "email.signature.update" : "email.signature.create", "email_signature", id, {
    label: parsed.data.label,
    isDefault: parsed.data.isDefault,
  });
  refresh();
  return parsed.data.id ? ok("Signature saved.") : ok("Signature saved.", { id, redirectTo: `/admin/email/signatures?s=${id}` });
}

export async function deleteSignatureAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/signatures");
  const id = String(fd.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Unknown signature.");
  if (await deleteSignature(ctx.db, id)) await auditAdmin(ctx, "email.signature.delete", "email_signature", id);
  refresh();
  redirect("/admin/email/signatures?deleted=1");
}

export async function defaultSignatureAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/signatures");
  const id = String(fd.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await getSignature(ctx.db, id))) return fail("Unknown signature.");
  await makeDefaultSignature(ctx.db, id);
  await auditAdmin(ctx, "email.signature.default", "email_signature", id);
  refresh();
  return ok("Default signature set. New emails start with it.");
}

/** A signature preview (signatures page): a short sample letter signed with the form's values. */
export async function previewSignature(fields: Record<string, string>): Promise<{ ok: true; html: string } | { ok: false; message: string }> {
  await requireAdmin("/admin/email/signatures");
  const parsed = signatureFormSchema.safeParse({ ...fields, label: fields.label || "Preview", fullName: fields.fullName || "Your name" });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the fields." };
  const v = parsed.data;
  const s = { fullName: v.fullName, title: v.title, company: v.company, imageUrl: v.imageUrl, imageShape: v.imageShape, phone: v.phone, email: v.email, website: v.website, links: v.links, socials: v.socials };
  const rendered = await renderEmail("compose", {
    subject: "Signature preview",
    preheader: "",
    blocks: [{ t: "p", runs: [{ v: "Hi there," }] }, { t: "p", runs: [{ v: "This is how your signature sits under a message." }] }],
    signature: s,
  });
  return { ok: true, html: previewDoc(rendered.html, fields.scheme === "dark" ? "dark" : "light") };
}
