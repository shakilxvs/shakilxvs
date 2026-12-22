import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd } from "@/lib/seo/jsonld";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/work.render";

export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("work", {
    title: "Work",
    description: "Selected work: websites, Shopify stores and custom software, live for real clients.",
    path: "/work",
  });
}

/** Work index: copy and order come from the page builder (Admin → Pages → Work). */
export default function WorkPage() {
  return (
    <CmsPage
      slug="work"
      renderers={renderers}
      before={
        <JsonLd
          data={breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Work", path: "/work" },
          ])}
        />
      }
    />
  );
}
