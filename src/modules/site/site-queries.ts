import "server-only";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { CONTENT_TAGS, contentFromDb, readContent } from "@/modules/content/source";
import { overlay, withDrafts, type SiteDrafts } from "./drafts";
import { GLOBAL_KEYS, GLOBALS, resolveGlobal, type GlobalKey } from "./globals";
import { isAdminPreview } from "./queries";
import { dbGetSiteDrafts, dbGetStoredGlobals, dbGetStringOverrides, type StoredGlobals } from "./site-repo";
import { resolveStrings, type Strings } from "./strings";
import { resolveTheme, themeCss, type Theme } from "./theme";

const empty = (): StoredGlobals => ({ theme: null, ...Object.fromEntries(GLOBAL_KEYS.map((k) => [k, null])) }) as StoredGlobals;

/**
 * Unpublished site-wide edits, only inside an admin's draft preview (the visual editor's
 * frame). Outside draft mode this reads no headers, so public pages stay static.
 */
const previewDrafts = cache(async (): Promise<SiteDrafts | null> => {
  if (!contentFromDb() || !(await inAdminPreview())) return null;
  return dbGetSiteDrafts(getDb()).catch(() => null);
});

/** Outside a request (scripts, tests, background work) draftMode() throws: there is no preview there. */
async function inAdminPreview(): Promise<boolean> {
  try {
    return await isAdminPreview();
  } catch (e) {
    unstable_rethrow(e);
    return false;
  }
}

/** Every global, resolved over its defaults (cached under the site tag; seed = defaults). Drafts in an admin preview. */
export const getSiteGlobals = cache(async () => {
  const live = await readContent({ tag: CONTENT_TAGS.site, key: ["globals"], db: dbGetStoredGlobals, seed: empty });
  const drafts = await previewDrafts();
  const stored = drafts ? withDrafts(live, drafts) : live;
  const out = Object.fromEntries(GLOBAL_KEYS.map((k) => [k, resolveGlobal(k, stored[k])])) as {
    [K in GlobalKey]: (typeof GLOBALS)[K]["defaults"];
  };
  return { ...out, theme: resolveTheme(stored.theme) as Theme };
});

/** All microcopy, overrides on top of the defaults. */
export const getStrings = cache(async (): Promise<Strings> => {
  const live = await readContent({ tag: CONTENT_TAGS.site, key: ["strings"], db: dbGetStringOverrides, seed: () => ({}) });
  const drafts = await previewDrafts();
  return resolveStrings(drafts ? overlay(live, drafts, "strings") : live);
});

/** Theme CSS for the public layouts: empty (no tag at all) while the theme is the default. */
export async function getThemeCss(): Promise<string> {
  return themeCss((await getSiteGlobals()).theme);
}

