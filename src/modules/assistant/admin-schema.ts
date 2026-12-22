import { z } from "zod";
import { checkbox, int } from "@/modules/admin/form-data";
import { LIMITS } from "./store";

export const assistantSettingsSchema = z.object({
  enabled: checkbox,
  dailyCap: int(LIMITS.dailyCap.min, LIMITS.dailyCap.max),
  maxOutputTokens: int(LIMITS.maxOutputTokens.min, LIMITS.maxOutputTokens.max),
  logConversations: checkbox,
  retentionDays: int(LIMITS.retentionDays.min, LIMITS.retentionDays.max),
});

export const conversationIdSchema = z.object({ id: z.uuid() });
