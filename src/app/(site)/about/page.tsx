import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd, organizationLd } from "@/lib/seo/jsonld";
import { SITE } from "@/lib/site";
import { getSocialProfiles } from "@/modules/settings";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/about.render";

export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("about", {
    title: "About",
    description: `shakilxvs is a product and technology studio based in ${SITE.location.city}, ${SITE.location.country}, founded by ${SITE.founder.name}. One team from strategy to code.`,
    path: "/about",
  });
}

/** About: sections, copy and order come from the page builder (Admin → Pages → About). */
export default async function AboutPage() {
  const sameAs = (await getSocialProfiles()).map((p) => p.href);
  return (
    <CmsPage
      slug="about"
      renderers={renderers}
      before={
        <JsonLd
          data={[
            organizationLd(sameAs),
            breadcrumbLd([
              { name: "Home", path: "/" },
              { name: "About", path: "/about" },
            ]),
          ]}
        />
      }
    />
  );
}
