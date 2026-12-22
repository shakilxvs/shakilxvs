/**
 * 301s from the legacy site's public URLs (crawled from https://shakilxvs.com and its
 * sitemap on 2026-12-22). Unchanged paths (/, /services, /contact, /log, /log/<id>, /pay,
 * /portal) need none. Legacy case studies (/projects/<slug>) go through
 * src/app/projects/[slug]/route.ts so unpublished ones land on /work instead of a 404.
 */
export type LegacyRedirect = { source: string; destination: string; statusCode: 301 };

const r = (source: string, destination: string): LegacyRedirect => ({ source, destination, statusCode: 301 });

export const LEGACY_REDIRECTS: LegacyRedirect[] = [
  r("/projects", "/work"),
  r("/blog", "/insights"),
  r("/blog/:slug", "/insights/:slug"),
  // Client reviews now sit beside the case studies.
  r("/reviews", "/work"),
  // The legacy app showcase and downloads have no direct successor.
  r("/apps", "/services"),
  r("/apps/:path*", "/services"),
  r("/files", "/"),
  r("/files/:path*", "/"),
];

/**
 * 301s for app features that were removed. Tasks (the XVSTask copy) left the app on 2026-12-22:
 * its data stays archived in the `work` schema, its old screens point at the dashboards.
 */
export const REMOVED_FEATURE_REDIRECTS: LegacyRedirect[] = [
  r("/admin/work", "/admin"),
  r("/admin/work/:path*", "/admin"),
  r("/hub/work", "/hub"),
  r("/hub/work/:path*", "/hub"),
];

/**
 * The six studio explorations had `concept-` slugs until 2026-12-22 (migration 0029): no public
 * URL says "concept" now. Old links and their share images keep working.
 */
export const RENAMED_CONCEPT_SLUGS: Readonly<Record<string, string>> = {
  "concept-warehouse-operations-platform": "warehouse-operations-platform",
  "concept-homeware-storefront": "homeware-storefront",
  "concept-support-inbox-triage": "support-inbox-triage",
  "concept-courier-delivery-app": "courier-delivery-app",
  "concept-coffee-roaster-brand": "coffee-roaster-brand",
  "concept-lifecycle-growth-program": "lifecycle-growth-program",
};

export const RENAMED_SLUG_REDIRECTS: LegacyRedirect[] = Object.entries(RENAMED_CONCEPT_SLUGS).flatMap(([from, to]) => [
  r(`/work/${from}`, `/work/${to}`),
  r(`/work/${from}/:path*`, `/work/${to}/:path*`),
]);

/** Where a legacy /projects/<slug> URL should go, given whether that case study is live. */
export function legacyProjectTarget(slug: string, published: boolean): string {
  return published ? `/work/${encodeURIComponent(slug)}` : "/work";
}
