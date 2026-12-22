import "server-only";
import { cache } from "react";
import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { GLOBAL_KEYS, GLOBALS, resolveGlobal, type GlobalKey } from "./globals";
import { dbGetStoredGlobals, dbGetStringOverrides, type StoredGlobals } from "./site-repo";
import { resolveStrings, type Strings } from "./strings";
import { resolveTheme, themeCss, type Theme } from "./theme";

const empty = (): StoredGlobals => ({ theme: null, ...Object.fromEntries(GLOBAL_KEYS.map((k) => [k, null])) }) as StoredGlobals;

/** Every global, resolved over its defaults (cached under the site tag; seed = defaults). */
export const getSiteGlobals = cache(async () => {
  const stored = await readContent({ tag: CONTENT_TAGS.site, key: ["globals"], db: dbGetStoredGlobals, seed: empty });
  const out = Object.fromEntries(GLOBAL_KEYS.map((k) => [k, resolveGlobal(k, stored[k])])) as {
    [K in GlobalKey]: (typeof GLOBALS)[K]["defaults"];
  };
  return { ...out, theme: resolveTheme(stored.theme) as Theme };
});

/** All microcopy, overrides on top of the defaults. */
export const getStrings = cache(async (): Promise<Strings> => {
  const overrides = await readContent({ tag: CONTENT_TAGS.site, key: ["strings"], db: dbGetStringOverrides, seed: () => ({}) });
  return resolveStrings(overrides);
});

/** Theme CSS for the public layouts: empty (no tag at all) while the theme is the default. */
export async function getThemeCss(): Promise<string> {
  return themeCss((await getSiteGlobals()).theme);
}
