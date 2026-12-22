import type { Metadata } from "next";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/legal.render";

export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("privacy", {
    title: "Privacy notice",
    description: "What shakilxvs collects when you use this site or send us a brief, why, and who helps us run it.",
    path: "/privacy",
  });
}

/*
 * Draft written for the rebuild (no privacy text existed on the legacy site). It describes the
 * current stack honestly and must be reviewed by a lawyer before launch. Edit it in Admin → Pages.
 */
export default function PrivacyPage() {
  return <CmsPage slug="privacy" renderers={renderers} />;
}
