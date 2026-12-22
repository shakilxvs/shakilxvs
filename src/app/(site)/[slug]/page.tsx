import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { listLiveCustomPages } from "@/modules/site/queries";
import { RESERVED_SLUGS } from "@/modules/site/slugs";

/** Custom pages built in Admin → Pages from library blocks. Static, refreshed on publish. */
export async function generateStaticParams() {
  return (await listLiveCustomPages()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (RESERVED_SLUGS.has(slug)) return {};
  return cmsMetadata(slug, { title: slug, description: "", path: `/${slug}` });
}

export default async function CustomPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  // Built-in pages live at their own routes (e.g. "home" is "/"), never under /[slug].
  if (RESERVED_SLUGS.has(slug)) notFound();
  return <CmsPage slug={slug} />;
}
