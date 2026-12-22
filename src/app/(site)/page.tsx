import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { offeredServices, organizationLd, websiteLd } from "@/lib/seo/jsonld";
import { SITE } from "@/lib/site";
import { listPractices } from "@/modules/services";
import { getSocialProfiles } from "@/modules/settings";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/home.render";

// The home page uses the bare brand name; inner pages get "Page · shakilxvs".
export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("home", {
    title: "shakilxvs · Software, stores and brands for growing teams",
    description: SITE.description,
    path: "/",
    absoluteTitle: true,
  });
}

/** Home: sections, copy and order come from the page builder (Admin → Pages → Home). */
export default async function Home() {
  const [profiles, practices] = await Promise.all([getSocialProfiles(), listPractices()]);
  const org = organizationLd(
    profiles.map((p) => p.href),
    offeredServices(practices),
  );
  return <CmsPage slug="home" renderers={renderers} before={<JsonLd data={[org, websiteLd()]} />} />;
}
