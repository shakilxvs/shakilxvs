import type { Metadata } from "next";
import { fmtDate } from "@/components/admin/ui";
import { PeopleOptionsProvider } from "@/components/admin/cms/people-options";
import { SiteEditor, type EditorProps } from "@/components/site-editor/editor";
import { listPeople } from "@/modules/people";
import { siteUrl } from "@/lib/site-url";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetTestimonialLink, adminTestimonialRows } from "@/modules/showcase/admin";
import { DRAFT_KEYS, DRAFT_LABELS, isDraftKey } from "@/modules/site/drafts";
import { editableGlobal, GLOBAL_KEYS } from "@/modules/site/globals";
import { dbGetPage, dbGetPageBySlug, dbListPages, dbListRevisions } from "@/modules/site/pages-repo";
import { dbGetSiteDrafts, dbGetStoredGlobals, dbGetStringOverrides } from "@/modules/site/site-repo";
import { pagePath } from "@/modules/site/slugs";
import { STRING_DEFS } from "@/modules/site/strings";
import { resolveTheme } from "@/modules/site/theme";
import "./site-editor.css";

export const metadata: Metadata = { title: "Site editor" };

const PANELS = ["page", "theme", "texts", "site", "testimonials"] as const;

/**
 * The visual site editor: every page, the header, footer, theme and site-wide texts in one place,
 * with a live preview of the real pages. Replaces the separate Pages, Site, Texts and Theme screens.
 */
export default async function Page({ searchParams }: PageProps<"/admin/editor">) {
  const sp = await searchParams;
  const panelParam = typeof sp.panel === "string" ? sp.panel : "page";
  const panel = (PANELS as readonly string[]).includes(panelParam) ? (panelParam as EditorProps["panel"]) : "page";
  const pageId = typeof sp.pageId === "string" && /^[0-9a-f-]{36}$/i.test(sp.pageId) ? sp.pageId : null;
  const { db } = await requireAdmin(pageId ? `/admin/editor?pageId=${pageId}` : `/admin/editor?page=${encodeURIComponent(typeof sp.page === "string" ? sp.page : "home")}`);
  // ?pageId= comes from the old /admin/pages/<id> addresses (301 in next.config.ts).
  const byId = pageId ? await dbGetPage(db, pageId) : null;
  const slug = byId?.slug ?? (typeof sp.page === "string" ? sp.page : "home");

  const [rows, page, stored, drafts, overrides, testimonialRows, testimonialLink] = await Promise.all([
    dbListPages(db),
    dbGetPageBySlug(db, slug).then(async (p) => p ?? (await dbGetPageBySlug(db, "home"))),
    dbGetStoredGlobals(db),
    dbGetSiteDrafts(db),
    dbGetStringOverrides(db),
    adminTestimonialRows(db),
    adminGetTestimonialLink(db),
  ]);

  if (!page) {
    return (
      <p className="a-banner" data-tone="error">
        No pages yet. Run the database seed (npm run db:seed), then open the editor again.
      </p>
    );
  }

  const [pageRevs, ...siteRevs] = await Promise.all([dbListRevisions(db, "page", page.id), ...DRAFT_KEYS.map((k) => dbListRevisions(db, "site", k))]);
  // People a "person" field can pick: everyone on the Team page (samples marked).
  const people = (await listPeople({ includeSamples: true })).map((p) => ({ value: p.handle, label: `${p.name}${p.role ? `, ${p.role}` : ""}${p.sample ? " (sample)" : ""}` }));
  const history: EditorProps["history"] = [
    ...pageRevs.map((r) => ({ id: r.id, area: "page" as const, label: page.draft.title, note: r.note, at: r.createdAt.toISOString(), when: fmtDate(r.createdAt, true) })),
    ...siteRevs.flatMap((list, i) =>
      list.map((r) => ({ id: r.id, area: DRAFT_KEYS[i], label: DRAFT_LABELS[DRAFT_KEYS[i]], note: r.note, at: r.createdAt.toISOString(), when: fmtDate(r.createdAt, true) })),
    ),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const site = Object.fromEntries(GLOBAL_KEYS.map((k) => [k, editableGlobal(k, k in drafts ? drafts[k] : stored[k])])) as EditorProps["site"];

  return (
    <PeopleOptionsProvider value={people}>
      <SiteEditor
        // A different page is a fresh editor (undo history is per page visit).
        key={page.id}
        panel={panel}
        pages={rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          path: pagePath(r.slug),
          kind: r.kind as "system" | "custom",
          unpublished: r.status !== "published" || r.dirty,
        }))}
        page={{
          id: page.id,
          slug: page.slug,
          path: pagePath(page.slug),
          kind: page.kind as "system" | "custom",
          live: page.status === "published",
          dirty: page.dirty || page.status !== "published",
          draft: page.draft,
        }}
        site={site}
        theme={resolveTheme("theme" in drafts ? drafts.theme : stored.theme)}
        strings={("strings" in drafts ? drafts.strings : overrides) as Record<string, string>}
        pendingSite={Object.keys(drafts).filter(isDraftKey)}
        stringDefs={Object.entries(STRING_DEFS)
          .filter(([, d]) => !("retired" in d))
          .map(([key, d]) => ({
            key,
            group: d.group,
            def: d.default,
            hint: "hint" in d ? (d.hint as string) : undefined,
            ...("options" in d ? { label: d.label, options: d.options } : {}),
          }))}
        history={history}
        testimonials={{ rows: testimonialRows, link: testimonialLink, origin: siteUrl() }}
      />
    </PeopleOptionsProvider>
  );
}
