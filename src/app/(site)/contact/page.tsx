import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd } from "@/lib/seo/jsonld";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/contact.render";

export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("contact", {
    title: "Start a project",
    description: "Tell us what you're building. Five short steps, then we reply with clear next steps.",
    path: "/contact",
  });
}

/** Contact: copy and side panel come from the page builder (Admin → Pages → Contact). */
export default function ContactPage() {
  return (
    <CmsPage
      slug="contact"
      renderers={renderers}
      before={
        <JsonLd
          data={breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Contact", path: "/contact" },
          ])}
        />
      }
    />
  );
}
