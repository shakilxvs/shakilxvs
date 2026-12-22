import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/lib/seo/og";
import { SITE } from "@/lib/site";
import { getPerson, listPersonHandles } from "@/modules/people";

export const alt = `Team profile at ${SITE.name}`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listPersonHandles()).map((handle) => ({ handle }));
}

export default async function Image({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const p = await getPerson(handle);
  return renderOg({ title: p ? `${p.name}, ${p.role}` : "Team", kicker: "Team", pastel: 1 });
}
