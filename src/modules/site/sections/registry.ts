import type { SectionDef, SystemPageSeed } from "./types";
import { blockDefs } from "./blocks.defs";
import * as about from "./about.defs";
import * as careers from "./careers.defs";
import * as contact from "./contact.defs";
import * as home from "./home.defs";
import * as identity from "./identity.defs";
import * as insights from "./insights.defs";
import * as legal from "./legal.defs";
import * as log from "./log.defs";
import * as services from "./services.defs";
import * as shop from "./shop.defs";
import { defs as socialDefs } from "./social.defs";
import * as team from "./team.defs";
import * as work from "./work.defs";

/**
 * Every section type and every built-in page. Pure data (no React), so the admin editor can
 * import it. Renderers are in ./render (server-only).
 */
const GROUPS = [home, services, work, about, team, careers, insights, log, contact, legal, shop, identity];

export const SECTION_DEFS: readonly SectionDef[] = [...blockDefs, ...socialDefs, ...GROUPS.flatMap((g) => g.defs as SectionDef[])] as SectionDef[];

const BY_TYPE = new Map(SECTION_DEFS.map((d) => [d.type, d]));

export function sectionDef(type: string): SectionDef | undefined {
  return BY_TYPE.get(type);
}

export const SYSTEM_PAGES: readonly SystemPageSeed[] = GROUPS.flatMap((g) => g.pages);

export function systemPage(slug: string): SystemPageSeed | undefined {
  return SYSTEM_PAGES.find((p) => p.slug === slug);
}

/** Types an editor may add to a page: library blocks plus that page's own types. */
export function sectionTypesFor(slug: string): SectionDef[] {
  return SECTION_DEFS.filter((d) => !d.pages || d.pages.includes(slug));
}

/** Library blocks only (for custom pages). */
export const LIBRARY_TYPES = SECTION_DEFS.filter((d) => !d.pages).map((d) => d.type);
