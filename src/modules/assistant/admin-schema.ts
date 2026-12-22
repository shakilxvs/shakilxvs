import { z } from "zod";
import { checkbox, int, lines } from "@/modules/admin/form-data";
import { COPY_FIELDS } from "./copy";
import { LIMITS } from "./store";

export const assistantSettingsSchema = z.object({
  enabled: checkbox,
  dailyCap: int(LIMITS.dailyCap.min, LIMITS.dailyCap.max),
  maxOutputTokens: int(LIMITS.maxOutputTokens.min, LIMITS.maxOutputTokens.max),
  logConversations: checkbox,
  retentionDays: int(LIMITS.retentionDays.min, LIMITS.retentionDays.max),
});

export const conversationIdSchema = z.object({ id: z.uuid() });

/** The text form: every field as typed; suggestions one per line. */
export const assistantCopySchema = z.object({
  ...COPY_FIELDS,
  suggestions: lines(20, 200).pipe(COPY_FIELDS.suggestions),
});
