import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd, serviceLd } from "@/lib/seo/jsonld";
import { listPractices } from "@/modules/services";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/services.render";

export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("services", {
    title: "Services",
    description:
      "Six practices under one roof: product engineering, commerce, websites, AI and automation, growth marketing and creative. Use one, or combine a few.",
    path: "/services",
  });
}

/** Services index: copy and order come from the page builder (Admin → Pages → Services). */
export default async function ServicesPage() {
  const practices = await listPractices();
  return (
    <CmsPage
      slug="services"
      renderers={renderers}
      before={
        <JsonLd
          data={[
            breadcrumbLd([
              { name: "Home", path: "/" },
              { name: "Services", path: "/services" },
            ]),
            ...practices.map((p) => serviceLd({ name: p.name, path: `/services/${p.slug}`, description: p.lead, serviceType: p.serviceTypes })),
          ]}
        />
      }
    />
  );
}
