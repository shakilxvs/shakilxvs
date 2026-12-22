import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/lib/seo/og";
import { SITE } from "@/lib/site";
import { getRolePage, listJobSlugs } from "@/modules/recruitment";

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
  const job = (await getRolePage(slug))?.job;
  return renderOg({ title: job?.title ?? "Careers", kicker: "Careers", pastel: 3 });
}
