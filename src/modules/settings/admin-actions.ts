"use server";

import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { revalidateContent } from "@/modules/admin/revalidate";
import { ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes } from "@/modules/admin/write";
import { settingsSchema } from "./admin-schema";
import type { SiteSettings } from "./defaults";
import { dbGetSettings, dbSaveSettings } from "./repo";

/** Saves the site settings row (id 1). Audited, then every public page is refreshed. */
export async function saveSettings(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/settings");
  const parsed = settingsSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const values: SiteSettings = parsed.data;

  const before = await dbGetSettings(ctx.db);
  await dbSaveSettings(ctx.db, values, ctx.actorId);
  await auditAdmin(ctx, "settings.update", "settings", "1", changes(before, values));
  revalidateContent(CONTENT_TAGS.settings);
  return ok("Settings saved. The site is updating.");
}
