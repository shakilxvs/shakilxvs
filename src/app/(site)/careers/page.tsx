import type { Metadata } from "next";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/careers.render";

// Saves refresh the list at once; the hourly pass drops a role when its deadline day ends.
export const revalidate = 3600;

export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("careers", {
    title: "Careers",
    description: "Remote roles at shakilxvs, led from Dhaka. See open roles, how we hire, or send a general application.",
    path: "/careers",
  });
}

/** Careers: sections, copy and order come from the page builder (Admin → Pages → Careers). */
export default function CareersPage() {
  return <CmsPage slug="careers" renderers={renderers} />;
}
