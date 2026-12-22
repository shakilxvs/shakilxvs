import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewBridge } from "@/components/site-editor/preview-bridge";
import { requireAdmin } from "@/modules/admin/context";
import { Sections } from "@/modules/site/cms-page";
import { dbGetPageBySlug } from "@/modules/site/pages-repo";
import { ALL_RENDERERS } from "@/modules/site/sections/all.render";
import { SLUG_PATTERN } from "@/modules/site/slugs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

/**
 * The visual editor's live preview of a page's draft, inside the real site layout (header,
 * footer and theme read their drafts too, in draft mode). Admin only, framed by /admin/editor on
 * this origin, under the nonce CSP. The bridge is the only client code it adds.
 */
export default async function PreviewPage({ params }: PageProps<"/preview/[slug]">) {
  const { slug } = await params;
  const { db } = await requireAdmin(`/admin/editor?page=${encodeURIComponent(slug)}`);
  if (!SLUG_PATTERN.test(slug)) notFound();
  const page = await dbGetPageBySlug(db, slug);
  if (!page) notFound();
  return (
    <>
      <Sections page={page.draft} slug={slug} draft renderers={ALL_RENDERERS} editor />
      <PreviewBridge />
    </>
  );
}
