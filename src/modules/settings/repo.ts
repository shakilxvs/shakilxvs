import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { siteSettings } from "@/lib/db/schema";
import { seedSettings, type SiteSettings } from "./defaults";
import { resolveSeoDefaults } from "./seo";

export type SettingsRow = typeof siteSettings.$inferSelect;

export function rowToSettings(r: SettingsRow): SiteSettings {
  return {
    showPlaceholders: r.showPlaceholders,
    replyWindow: r.replyWindow,
    contactEmail: r.contactEmail,
    socials: r.socials ?? [],
    seoTitle: r.seoTitle,
    seoDescription: r.seoDescription,
    showClientLogos: r.showClientLogos,
    clientLogosTitle: r.clientLogosTitle,
    seoDefaults: resolveSeoDefaults(r.seoDefaults),
  };
}

/** The settings row, or the seed values when it has not been created yet. */
export async function dbGetSettings(db: Db): Promise<SiteSettings> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  return row ? rowToSettings(row) : seedSettings();
}

export async function dbSaveSettings(db: Db, values: SiteSettings, actorId: string | null) {
  await db
    .insert(siteSettings)
    .values({ id: 1, ...values, updatedBy: actorId })
    .onConflictDoUpdate({ target: siteSettings.id, set: { ...values, updatedBy: actorId, updatedAt: new Date() } });
}
