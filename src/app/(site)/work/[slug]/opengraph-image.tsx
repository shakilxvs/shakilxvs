import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/lib/seo/og";
import { getProject, listProjectSlugs } from "@/modules/projects";
import { practiceName, practicePastel } from "@/modules/services";

export const alt = "A shakilxvs case study";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listProjectSlugs()).map((slug) => ({ slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const project = await getProject((await params).slug);
  if (!project) return renderOg({ title: "Selected work", kicker: "Work" });
  return renderOg({ title: project.title, kicker: practiceName(project.practice), pastel: practicePastel(project.practice) });
}
