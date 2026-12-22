import { isConcept } from "./concepts";

/**
 * Legacy store case studies retired from the public site (audit C16, D4): the "… Shopify Store"
 * entries imported from the old site, plus the one Shopify store whose title says
 * "E-commerce Store". Their rows stay (archived), so the owner can rewrite and republish any of
 * them from the admin. drizzle/0019_content_models.sql applies the same rule to the database,
 * and the seed files use it so a fresh database and the no-DB fallback never list them.
 * Concept projects are never retired.
 */
export const RETIRED_TITLE_SUFFIX = "Shopify Store";
export const RETIRED_EXTRA_SLUGS: readonly string[] = ["emily-b-dermacosmetics-e-commerce-store"];

export function isRetiredProject(p: { slug: string; title: string; tags: string[] }): boolean {
  if (isConcept(p)) return false;
  return p.title.trim().endsWith(RETIRED_TITLE_SUFFIX) || RETIRED_EXTRA_SLUGS.includes(p.slug);
}
