import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/lib/seo/og";
import { getLogPost, listLogPostIds } from "@/modules/log";

export const alt = "A post from Shakil Ahmed's LogBook";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listLogPostIds()).map((id) => ({ id }));
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = await getLogPost(id);
  if (!post) return renderOg({ title: "LogBook", kicker: "@shakilxvs" });
  return renderOg({ title: post.title, kicker: "LogBook", pastel: 2 });
}
