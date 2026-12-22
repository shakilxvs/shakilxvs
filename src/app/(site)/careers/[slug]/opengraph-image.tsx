import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/lib/seo/og";
import { SITE } from "@/lib/site";
import { getRolePage, listJobSlugs } from "@/modules/recruitment";
import { getStrings } from "@/modules/site/site-queries";

// Static by convention: a per-request alt needs generateImageMetadata, which changes the image URL.
export const alt = `A role at ${SITE.name}`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listJobSlugs()).map((slug) => ({ slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // A paused, filled or closed role keeps its page, so its share card keeps its title too.
  const [page, strings] = await Promise.all([getRolePage(slug), getStrings()]);
  const job = page?.job;
  return renderOg({ title: job?.title ?? strings["careers.role.og_fallback"], kicker: strings["careers.role.og_kicker"], pastel: 3 });
}
