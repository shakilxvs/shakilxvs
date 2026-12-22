import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { getPublishedPage, listLiveCustomPages } from "@/modules/site/queries";
import { RESERVED_SLUGS } from "@/modules/site/slugs";

/** Custom pages built in Admin → Pages from library blocks. Static, refreshed on publish. */
export async function generateStaticParams() {
  return (await listLiveCustomPages()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // An unknown address renders the 404, so it gets the 404's title, not the slug as a title.
  if (RESERVED_SLUGS.has(slug) || !(await getPublishedPage(slug))) return { title: "Page not found", robots: { index: false } };
  return cmsMetadata(slug, { title: slug, description: "", path: `/${slug}` });
}

export default async function CustomPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  // Built-in pages live at their own routes (e.g. "home" is "/"), never under /[slug].
  if (RESERVED_SLUGS.has(slug)) notFound();
  return <CmsPage slug={slug} />;
}
