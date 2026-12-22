import type { Metadata } from "next";
import { SITE } from "@/lib/site";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/identity.render";

export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("identity", {
    title: "Identity",
    description: `Facts about ${SITE.name}: what the studio is, who founded it, where it is based, what it offers and how to reach it.`,
    path: "/identity",
  });
}

/**
 * /identity: the studio's facts for people and machines. Wording and extra facts: Admin → Pages
 * → Identity. The facts themselves come from People, Site → Contact, Services and Settings.
 */
export default function IdentityPage() {
  return <CmsPage slug="identity" renderers={renderers} />;
}
