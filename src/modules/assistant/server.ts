import "server-only";
import { createHmac } from "node:crypto";
import { unstable_cache } from "next/cache";
import { env } from "@/env";
import { CONTENT_TAGS, contentCacheScope, readContent } from "@/modules/content/source";
import { collectDocs } from "./docs";
import { applyExclude, resolveExclude } from "./exclude";
import { resolveCopy } from "./copy";
import { buildIndex, type SearchIndex } from "./search";
import { dhakaDay } from "@/lib/format";
import { DEFAULT_SETTINGS, getAssistantSettings, type AssistantSettings } from "./store";

/** Tags of everything the index is built from: a publish anywhere rebuilds it. */
export const INDEX_TAGS = [
  CONTENT_TAGS.services,
  CONTENT_TAGS.projects,
  CONTENT_TAGS.posts,
  CONTENT_TAGS.jobs,
  CONTENT_TAGS.people,
  CONTENT_TAGS.shop,
  CONTENT_TAGS.settings,
  // What the assistant may use (Admin → Assistant) is part of the index.
  CONTENT_TAGS.assistant,
];

/**
 * The search index as plain JSON: computed once at build (the /assistant-index.json route is
 * prerendered) and kept in the data cache until a publish expires one of INDEX_TAGS.
 */
export const getAssistantIndex: () => Promise<SearchIndex> = unstable_cache(
  async () => {
    const [docs, config] = await Promise.all([collectDocs(), getAssistantConfig()]);
    return buildIndex(applyExclude(docs, config.exclude));
  },
  ["assistant-index", "v2", contentCacheScope()],
  { tags: INDEX_TAGS },
);

/** The owner's assistant settings (cached; refreshed when admin saves them). Defaults without a DB. */
export async function getAssistantConfig(): Promise<AssistantSettings> {
  const cached = await readContent({ tag: CONTENT_TAGS.assistant, key: ["settings", "v2"], db: getAssistantSettings, seed: () => ({ ...DEFAULT_SETTINGS }) });
  // The data cache outlives deploys: an entry written by an older build may lack newer fields.
  return { ...DEFAULT_SETTINGS, ...cached, copy: resolveCopy(cached?.copy), exclude: resolveExclude(cached?.exclude) };
}

/**
 * HMAC of the IP with the app secret and today's date, cut to 16 hex characters: the same
 * visitor groups within a day, and the address can't be recovered or linked across days.
 */
export function hashIp(ip: string, now = new Date()): string {
  return createHmac("sha256", env().authSecret).update(`assistant-ip:${dhakaDay(now)}:${ip}`).digest("hex").slice(0, 16);
}
