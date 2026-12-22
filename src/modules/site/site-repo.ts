import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { siteDrafts, siteSettings, siteStrings } from "@/lib/db/schema";
import { isDraftKey, type DraftKey, type SiteDrafts } from "./drafts";
import { GLOBAL_KEYS, type GlobalKey } from "./globals";

export type StoredGlobals = Record<GlobalKey | "theme", unknown>;

/** Raw globals + theme columns of the site_settings row (null = defaults). */
export async function dbGetStoredGlobals(db: Db): Promise<StoredGlobals> {
  const [row] = await db
    .select({
      theme: siteSettings.theme,
      nav: siteSettings.nav,
      footer: siteSettings.footer,
      contact: siteSettings.contact,
      announcement: siteSettings.announcement,
      errorPages: siteSettings.errorPages,
    })
    .from(siteSettings)
    .where(eq(siteSettings.id, 1))
    .limit(1);
  return { theme: row?.theme ?? null, ...Object.fromEntries(GLOBAL_KEYS.map((k) => [k, row?.[k] ?? null])) } as StoredGlobals;
}

/** Writes one global (or the theme). Creates the settings row if it does not exist yet. */
export async function dbSaveGlobal(db: Db, key: GlobalKey | "theme", value: unknown, actorId: string | null) {
  const set = { [key]: value, updatedBy: actorId } as Record<string, unknown>;
  await db
    .insert(siteSettings)
    .values({ id: 1, ...set })
    .onConflictDoUpdate({ target: siteSettings.id, set: { ...set, updatedAt: new Date() } });
}

export async function dbGetStringOverrides(db: Db): Promise<Record<string, string>> {
  const rows = await db.select({ key: siteStrings.key, value: siteStrings.value }).from(siteStrings);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

/** Upserts changed strings; an empty value deletes the override (back to the default). */
export async function dbSaveStrings(db: Db, changes: Record<string, string>, actorId: string | null) {
  await db.transaction(async (tx) => {
    for (const [key, value] of Object.entries(changes)) {
      if (!value.trim()) await tx.delete(siteStrings).where(eq(siteStrings.key, key));
      else
        await tx
          .insert(siteStrings)
          .values({ key, value, updatedBy: actorId })
          .onConflictDoUpdate({ target: siteStrings.key, set: { value, updatedBy: actorId, updatedAt: new Date() } });
    }
  });
}

/* ---------- Visual editor drafts (site_drafts) ---------- */

/** Every unpublished site-wide area, keyed by area. Unknown keys are ignored. */
export async function dbGetSiteDrafts(db: Db): Promise<SiteDrafts> {
  const rows = await db.select({ key: siteDrafts.key, value: siteDrafts.value }).from(siteDrafts);
  return Object.fromEntries(rows.filter((r) => isDraftKey(r.key)).map((r) => [r.key, r.value])) as SiteDrafts;
}

export async function dbSaveSiteDraft(db: Db, key: DraftKey, value: unknown, actorId: string | null) {
  await db
    .insert(siteDrafts)
    .values({ key, value, updatedBy: actorId })
    .onConflictDoUpdate({ target: siteDrafts.key, set: { value, updatedBy: actorId, updatedAt: new Date() } });
}

export async function dbDeleteSiteDrafts(db: Db, keys: readonly DraftKey[]) {
  if (keys.length) await db.delete(siteDrafts).where(inArray(siteDrafts.key, [...keys]));
}

/** Replaces every string override with `overrides` (the strings draft is the whole map). */
export async function dbReplaceStrings(db: Db, overrides: Record<string, string>, actorId: string | null) {
  const live = await dbGetStringOverrides(db);
  const changes: Record<string, string> = Object.fromEntries(Object.keys(live).map((k) => [k, ""]));
  Object.assign(changes, overrides);
  await dbSaveStrings(db, changes, actorId);
}
