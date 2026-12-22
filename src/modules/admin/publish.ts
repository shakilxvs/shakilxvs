import { z } from "zod";

/** Editor submit buttons send one of these as `intent`. */
export const INTENTS = ["save", "publish", "unpublish", "archive", "restore"] as const;
export type Intent = (typeof INTENTS)[number];

export const intentField = z.enum(INTENTS).default("save");

/** Optional row id from a hidden input ("" = new row). */
export const optionalId = z.uuid().optional().or(z.literal("").transform(() => undefined));

/** Status after a submit: save keeps the current one (new rows start as drafts). */
export function nextStatus(intent: Intent, current: string | undefined): "draft" | "published" | "archived" {
  if (intent === "publish") return "published";
  if (intent === "unpublish" || intent === "restore") return "draft";
  if (intent === "archive") return "archived";
  return current === "published" || current === "archived" ? current : "draft";
}

export const INTENT_MESSAGES: Record<Intent, string> = {
  save: "Saved.",
  publish: "Published. The public pages refresh on their next visit.",
  unpublish: "Moved to drafts. It is no longer on the public site.",
  archive: "Archived. It is kept in history and hidden everywhere.",
  restore: "Restored to drafts.",
};
