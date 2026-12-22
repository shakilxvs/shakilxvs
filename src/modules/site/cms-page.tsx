import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { PageSnapshot, SectionDoc } from "@/lib/db/schema";
import { cldStatic } from "@/lib/cloudinary-loader";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { parseProps } from "./fields";
import { getPublishedPage, loadPageForRender } from "./queries";
import { renderers as blockRenderers } from "./sections/blocks.render";
import { renderers as socialRenderers } from "./sections/social.render";
import { sectionDef } from "./sections/registry";
import type { SectionComponent, SectionCtx } from "./sections/types";

export type Renderers = Record<string, SectionComponent<never>>;

/** Renders one stored section, or nothing when its type is unknown or its props are invalid. */
function renderSection(s: SectionDoc, index: number, ctx: Omit<SectionCtx, "index" | "id">, renderers: Renderers, firsts: Map<string, number>) {
  const def = sectionDef(s.type);
  const Component = renderers[s.type] ?? blockRenderers[s.type] ?? socialRenderers[s.type];
  if (!def || !Component) return null;
  const parsed = parseProps(def.fields, def.defaults, s.props);
  if (!parsed.ok) {
    console.error(JSON.stringify({ event: "cms.section_invalid", page: ctx.pageSlug, type: s.type, errors: parsed.errors.slice(0, 5) }));
    return null;
  }
  if (!firsts.has(s.type)) firsts.set(s.type, index);
  const first = firsts.get(s.type) === index;
  const C = Component as SectionComponent<Record<string, unknown>>;
  return <C key={s.id} props={parsed.value} ctx={{ ...ctx, index, id: (base) => (first ? base : `${base}-${index}`) }} />;
}

export function Sections({ page, slug, draft, renderers }: { page: PageSnapshot; slug: string; draft: boolean; renderers: Renderers }) {
  const firsts = new Map<string, number>();
  return page.sections.map((s, i) => (s.visible ? renderSection(s, i, { pageSlug: slug, draft }, renderers, firsts) : null));
}

/** Small bar shown only in an admin's draft preview. Plain links, no client JS. */
function DraftBar({ slug }: { slug: string }) {
  return (
    <div role="status" style={{ position: "sticky", top: 0, zIndex: 40, background: "var(--deep)", color: "var(--on-deep)", font: "600 14px/1.4 var(--font-sans)" }}>
      <div className="w" style={{ display: "flex", gap: 16, alignItems: "center", justifyContent: "space-between", padding: "10px 40px" }}>
        <span>Draft preview. Only you can see this.</span>
        <a href={`/api/cms/draft/exit?slug=${encodeURIComponent(slug)}`} style={{ color: "var(--on-deep)" }}>
          Leave preview
        </a>
      </div>
    </div>
  );
}

/**
 * A CMS-driven page: the live snapshot (static, ISR via the pages tag), or the draft inside an
 * admin's preview. Missing or unpublished pages 404.
 */
export async function CmsPage({ slug, renderers = {}, before }: { slug: string; renderers?: Renderers; before?: React.ReactNode }) {
  const { page, draft } = await loadPageForRender(slug);
  if (!page) notFound();
  return (
    <>
      {draft ? <DraftBar slug={slug} /> : null}
      {before}
      <Sections page={page} slug={slug} draft={draft} renderers={renderers} />
    </>
  );
}

/** Page metadata from the CMS SEO fields (live snapshot), with `fallback` for anything empty. */
export async function cmsMetadata(
  slug: string,
  fallback: { title: string; description: string; path: string; absoluteTitle?: boolean },
): Promise<Metadata> {
  const page = await getPublishedPage(slug);
  const seo = page?.seo;
  const title = seo?.title || page?.title || fallback.title;
  const meta = pageMetadata({
    title,
    // A page built without an SEO description still gets one (empty would drop the meta tag).
    description: seo?.description || fallback.description || SITE.description,
    path: fallback.path,
    image: seo?.image ? cldStatic(seo.image.path) : undefined,
    noindex: seo?.noindex,
  });
  return fallback.absoluteTitle ? { ...meta, title: { absolute: title } } : meta;
}
