import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { offeredServices, organizationLd, websiteLd } from "@/lib/seo/jsonld";
import { listPractices } from "@/modules/services";
import { getSeoDefaults } from "@/modules/settings/queries";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/home.render";

// The home page uses the bare brand name; inner pages get "Page · shakilxvs".
export async function generateMetadata(): Promise<Metadata> {
  const { org } = await getSeoDefaults();
  return cmsMetadata("home", {
    title: "shakilxvs · Software, stores and brands for growing teams",
    description: org.description,
    path: "/",
    absoluteTitle: true,
  });
}

/** Home: sections, copy and order come from the page builder (Admin → Pages → Home). */
export default async function Home() {
  const [{ org }, practices] = await Promise.all([getSeoDefaults(), listPractices()]);
  const ld = organizationLd(org.sameAs, offeredServices(practices), org);
  return <CmsPage slug="home" renderers={renderers} before={<JsonLd data={[ld, websiteLd(org)]} />} />;
}
