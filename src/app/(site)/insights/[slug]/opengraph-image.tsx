import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/lib/seo/og";
import { getPost, listPostSlugs } from "@/modules/blog";
import { practiceName, practicePastel } from "@/modules/services";

export const alt = "An article from shakilxvs Insights";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listPostSlugs()).map((slug) => ({ slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return renderOg({ title: "Insights", kicker: "shakilxvs" });
  return renderOg({ title: post.title, kicker: practiceName(post.practice), pastel: practicePastel(post.practice) });
}
