import type { Metadata } from "next";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/legal.render";

export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("terms", {
    title: "Terms of use",
    description: "The plain terms for using the shakilxvs website. Project work is covered by its own written agreement.",
    path: "/terms",
  });
}

/*
 * Draft written for the rebuild (no terms existed on the legacy site). Must be reviewed by a
 * lawyer before launch; governing law stays a labelled slot (sample content only) until the
 * owner confirms it. Edit it in Admin → Pages.
 */
export default function TermsPage() {
  return <CmsPage slug="terms" renderers={renderers} />;
}
