"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes } from "@/modules/admin/write";
import { assistantSettingsSchema, conversationIdSchema } from "./admin-schema";
import { deleteAllConversations, deleteConversation, getAssistantSettings, purgeConversations, saveAssistantSettings } from "./store";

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
