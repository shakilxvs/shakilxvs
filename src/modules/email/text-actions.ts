"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/modules/admin/context";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, ok, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes } from "@/modules/admin/write";
import { CONTENT_TAGS } from "@/modules/content/source";
import { renderEmail } from "./index";
import { listEmailCopy, saveEmailCopy, TEXT_MAX, type TextTarget } from "./copy-store";
import { isTemplateName, templateText, TEMPLATES, type TemplateName } from "./templates";

/**
 * Email → Templates: the owner's wording for system emails. Preview renders unsaved text with
 * the sample content; save stores only what differs from the built-in text; reset removes it.
 */

const LAYOUT_SAMPLE: TemplateName = "announcement";

function target(raw: unknown): TextTarget | null {
  const v = String(raw ?? "");
  if (v === "_layout") return "_layout";
  return isTemplateName(v) && templateText(v) ? v : null;
}

/** The template a text target is previewed in (the shared footer shows in an announcement). */
export async function previewTemplateFor(t: TextTarget): Promise<TemplateName> {
  return t === "_layout" ? LAYOUT_SAMPLE : t;
}

function valuesFrom(fd: FormData, t: TextTarget): Record<string, string> {
  const defs = templateText(t)!;
  const out: Record<string, string> = {};
  for (const k of Object.keys(defs.copy)) out[k] = String(fd.get(`copy.${k}`) ?? "").slice(0, TEXT_MAX);
  return out;
}

export type TextPreview = { ok: true; subject: string; html: string } | { ok: false; message: string };

/** Renders the email with the typed (unsaved) wording. Nothing is stored. */
export async function previewEmailText(fd: FormData): Promise<TextPreview> {
  await requireAdmin("/admin/email/templates");
  const t = target(fd.get("template"));
  if (!t) return { ok: false, message: "This email has no fixed text." };
  const name = await previewTemplateFor(t);
  const r = await renderEmail(name, TEMPLATES[name].component.PreviewProps as never, { template: t, copy: valuesFrom(fd, t) });
  return { ok: true, subject: r.subject, html: r.html };
}

/** Saves (intent "save") or resets (intent "reset") a template's wording. Audited. */
export async function saveEmailText(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/email/templates");
  const t = target(fd.get("template"));
  if (!t) return fail("This email has no fixed text.");
  const reset = fd.get("intent") === "reset";
  const before = (await listEmailCopy(ctx.db))[t] ?? {};
  const after = await saveEmailCopy(ctx.db, t, reset ? {} : valuesFrom(fd, t), ctx.actorId);
  await auditAdmin(ctx, reset ? "email.text_reset" : "email.text", "email_template", t, changes(before, after));
  revalidateContent(CONTENT_TAGS.email);
  revalidatePath("/admin/email/templates");
  return ok(reset ? "Back to the built-in text." : "Text saved. New emails use it.");
}
