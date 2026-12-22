import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd } from "@/lib/seo/jsonld";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/contact.render";
import { getStrings } from "@/modules/site/site-queries";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getStrings();
  return cmsMetadata("contact", {
    title: s["contact.meta.title"],
    description: s["contact.meta.description"],
    path: "/contact",
  });
}

/** Contact: copy and side panel come from the page builder (Admin → Pages → Contact). */
export default async function ContactPage() {
  const s = await getStrings();
  return (
    <CmsPage
      slug="contact"
      renderers={renderers}
      before={
        <JsonLd
          data={breadcrumbLd([
            { name: s["contact.crumb.home"], path: "/" },
            { name: s["contact.crumb.contact"], path: "/contact" },
          ])}
        />
      }
    />
  );
}
