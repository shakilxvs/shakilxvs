import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/lib/seo/og";
import { getPractice, listPracticeSlugs } from "@/modules/services";

export const alt = "A shakilxvs practice";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listPracticeSlugs()).map((slug) => ({ slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const practice = await getPractice((await params).slug);
  return renderOg({ title: practice?.headline ?? "Services", kicker: practice?.name ?? "Services", pastel: practice?.pastel ?? 1 });
}
