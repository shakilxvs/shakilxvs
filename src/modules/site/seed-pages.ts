import type { PageSnapshot, SectionDoc, SeoFields } from "@/lib/db/schema/site";
import { sectionDef, SYSTEM_PAGES, systemPage } from "./sections/registry";
import type { SystemPageSeed } from "./sections/types";

export const EMPTY_SEO: SeoFields = { title: "", description: "", image: null, noindex: false };

/** A built-in page's seed sections: each type's defaults (today's copy) plus any overrides. */
export function seedSections(seed: SystemPageSeed): SectionDoc[] {
  return seed.sections.map((s, i) => ({
    id: `${seed.slug}-${i}`,
    type: s.type,
    props: structuredClone({ ...(sectionDef(s.type)?.defaults ?? {}), ...(s.props ?? {}) }),
    visible: s.visible ?? true,
  }));
}

export function seedSnapshot(seed: SystemPageSeed): PageSnapshot {
  return { title: seed.title, seo: { ...EMPTY_SEO, title: seed.seo.title, description: seed.seo.description }, sections: seedSections(seed) };
}

/** Seed snapshot of a built-in page, or null for any other slug (custom pages have no seed). */
export function seedPage(slug: string): PageSnapshot | null {
  const seed = systemPage(slug);
  return seed ? seedSnapshot(seed) : null;
}

export { SYSTEM_PAGES };
