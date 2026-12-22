"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes } from "@/modules/admin/write";
import { assistantCopySchema, assistantSettingsSchema, conversationIdSchema } from "./admin-schema";
import { generateText } from "ai";
import { DEFAULT_COPY } from "./copy";
import { normalisePath, resolveExclude } from "./exclude";
import { createModel, describeProviderError, providerInfo } from "./provider";
import { DOC_KINDS } from "./search";
import {
  deleteAllConversations,
  deleteConversation,
  getAssistantSettings,
  purgeConversations,
  saveAssistantCopy,
  saveAssistantExclude,
  saveAssistantSettings,
} from "./store";

/** Saves the assistant switches. Audited; public pages refresh (the launcher follows `enabled`). */
export async function saveAssistant(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/assistant");
  const parsed = assistantSettingsSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error, "Some settings need a look.");
  const before = await getAssistantSettings(ctx.db);
  await saveAssistantSettings(ctx.db, parsed.data, ctx.actorId);
  // A shorter retention applies at once.
  if (parsed.data.retentionDays < before.retentionDays) await purgeConversations(ctx.db, parsed.data.retentionDays);
  await auditAdmin(ctx, "assistant.settings", "assistant", "1", changes(before, parsed.data));
  revalidateContent(CONTENT_TAGS.assistant);
  return ok("Assistant settings saved.");
}

/**
 * Saves the widget text, the model's tone block and the accent (D-022), or resets them to the
 * defaults (intent "reset"). Audited with the changed fields; public pages refresh.
 */
export async function saveAssistantText(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/assistant");
  const reset = fd.get("intent") === "reset";
  const parsed = reset ? { success: true as const, data: DEFAULT_COPY } : assistantCopySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error, "Some text needs a look.");
  const before = await getAssistantSettings(ctx.db);
  await saveAssistantCopy(ctx.db, parsed.data, ctx.actorId);
  await auditAdmin(ctx, reset ? "assistant.text_reset" : "assistant.text", "assistant", "1", changes(before.copy, parsed.data));
  revalidateContent(CONTENT_TAGS.assistant);
  return ok(reset ? "Assistant text reset to the defaults." : "Assistant text saved.");
}

/** Deletes one conversation log. Audited (id only: the log itself is gone). */
export async function removeConversation(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/assistant");
  const parsed = conversationIdSchema.safeParse(formObject(fd));
  if (!parsed.success) return fail("That conversation could not be found.");
  const gone = await deleteConversation(ctx.db, parsed.data.id);
  if (!gone) return fail("That conversation was already deleted.");
  await auditAdmin(ctx, "assistant.conversation_delete", "assistant", parsed.data.id);
  revalidatePath("/admin/assistant");
  // Server-side: the detail page 404s once its row is gone, so a client redirect would never run.
  redirect("/admin/assistant");
}

/** Deletes every conversation log. Audited with the count. */
export async function removeAllConversations(): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/assistant");
  const n = await deleteAllConversations(ctx.db);
  await auditAdmin(ctx, "assistant.conversation_delete_all", "assistant", "all", { count: n });
  revalidatePath("/admin/assistant");
  return ok(n ? `Deleted ${n} conversation${n === 1 ? "" : "s"}.` : "There were no conversations to delete.");
}

/**
 * Saves what the assistant may use. The form sends the content types and listed pages that stay
 * in (`use_kind`, `use_url`) next to every listed page (`listed_url`), so a page published later
 * is in by default; `extra` holds other paths or "/path/*" rules, one per line. The index is
 * rebuilt, so excluded pages stop showing in answers at once. Audited.
 */
export async function saveAssistantSources(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/assistant");
  const useKinds = new Set(fd.getAll("use_kind").map(String));
  const kinds = DOC_KINDS.filter((k) => !useKinds.has(k));
  const used = new Set(fd.getAll("use_url").map((u) => normalisePath(String(u))));
  const listed = fd.getAll("listed_url").map((u) => normalisePath(String(u)));
  const extra = String(fd.get("extra") ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const bad = extra.find((l) => !/^(\/|https:\/\/)\S*$/.test(l));
  if (bad) return fail("Some paths need a look.", { extra: `“${bad.slice(0, 60)}” is not a path. Start each line with / (for example /privacy or /insights/*).` });
  const exclude = resolveExclude({ kinds, urls: [...listed.filter((u) => !used.has(u)), ...extra] });
  const before = await getAssistantSettings(ctx.db);
  await saveAssistantExclude(ctx.db, exclude, ctx.actorId);
  await auditAdmin(ctx, "assistant.sources", "assistant", "1", changes(before.exclude, exclude));
  revalidateContent(CONTENT_TAGS.assistant);
  const n = exclude.kinds.length + exclude.urls.length;
  return ok(n ? "Saved. The assistant no longer answers from what you left out." : "Saved. The assistant can use every public page.");
}

export type ProviderCheck = { ok: boolean; message: string };

/**
 * Sends one tiny request to the configured model to see whether it answers. Uses one request
 * of the provider's free quota (not the site's daily cap). Errors are described without any
 * key, header or response body. Audited.
 */
export async function checkAssistantProvider(): Promise<ProviderCheck> {
  const ctx = await requireAdmin("/admin/assistant");
  const made = createModel();
  if (!made) return { ok: false, message: providerInfo().reason ?? "No model is configured." };
  const started = Date.now();
  let result: ProviderCheck;
  try {
    await generateText({ model: made.model, prompt: "Reply with the single word OK.", maxOutputTokens: 5, abortSignal: AbortSignal.timeout(12_000) });
    result = { ok: true, message: `Reachable: ${made.info.label} answered in ${Date.now() - started} ms.` };
  } catch (err) {
    result = { ok: false, message: `Not reachable: ${describeProviderError(err)}.` };
  }
  await auditAdmin(ctx, "assistant.check", "assistant", "1", { ok: result.ok });
  return result;
}
