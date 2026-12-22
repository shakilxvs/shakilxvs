import type { Metadata } from "next";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/careers.render";
import { getStrings } from "@/modules/site/site-queries";

// Saves refresh the list at once; the hourly pass drops a role when its deadline day ends.
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return cmsMetadata("careers", { title: s["careers.meta.title"], description: s["careers.meta.description"], path: "/careers" });
}

/** Careers: sections, copy and order come from the page builder (Admin → Pages → Careers). */
export default function CareersPage() {
  return <CmsPage slug="careers" renderers={renderers} />;
}
