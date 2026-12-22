import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { PageSnapshot, SectionDoc } from "@/lib/db/schema";
import { cldStatic } from "@/lib/cloudinary-loader";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import type { CSSProperties } from "react";
import { parseProps, sectionStyle, type SectionStyle } from "./fields";
import st from "./section-style.module.css";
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
  const out = <C key={s.id} props={parsed.value} ctx={{ ...ctx, index, id: (base) => (first ? base : `${base}-${index}`) }} />;
  const style = sectionStyle(parsed.value as Record<string, unknown>);
  return style ? <Styled key={s.id} style={style}>{out}</Styled> : out;
}

/**
 * A section with a look set in the editor (background, text colour, spacing, screens, link
 * name). The wrapper has no box of its own; see section-style.module.css.
 */
function Styled({ style, children }: { style: SectionStyle; children: React.ReactNode }) {
  const vars: Record<string, string> = {};
  if (style.bg === "custom" && style.bgColor) vars["--sx-custom"] = style.bgColor;
  if (style.ink) vars["--sx-ink"] = style.ink;
  const bg = style.bg === "custom" && !style.bgColor ? "" : style.bg;
  return (
    <>
      {style.anchor ? <span id={style.anchor} className={st.anchor} aria-hidden="true" /> : null}
      <div
        className={st.s}
        data-bg={bg || undefined}
        data-ink={style.ink ? "" : undefined}
        data-space={style.space || undefined}
        data-show={style.show || undefined}
        style={vars as CSSProperties}
      >
        {children}
      </div>
    </>
  );
}

export function Sections({
  page,
  slug,
  draft,
  renderers,
  editor = false,
}: {
  page: PageSnapshot;
  slug: string;
  draft: boolean;
  renderers: Renderers;
  /**
   * The visual editor's preview: each section is wrapped in a box-less marker the editor uses to
   * select it, and a section that can't render yet shows a note instead of vanishing.
   * Public pages never set this, so their markup is unchanged.
   */
  editor?: boolean;
}) {
  const firsts = new Map<string, number>();
  return page.sections.map((s, i) => {
    if (!s.visible) return null;
    const out = renderSection(s, i, { pageSlug: slug, draft }, renderers, firsts);
    if (!editor) return out;
    return (
      <div key={s.id} data-sx-section={s.id} style={{ display: "contents" }}>
        {out ?? <EditorNote label={sectionDef(s.type)?.label ?? s.type} />}
      </div>
    );
  });
}

/** Stand-in for a section whose fields don't pass yet (editor preview only). */
function EditorNote({ label }: { label: string }) {
  return (
    <section className="w" style={{ padding: "40px 40px" }}>
      <p style={{ margin: 0, padding: "18px 20px", border: "2px dashed var(--line)", borderRadius: "var(--r2)", color: "var(--ink2)", font: "500 15px/1.5 var(--font-sans)" }}>
        {label}: some fields need a look before this section can show.
      </p>
    </section>
  );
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
