import type { Metadata } from "next";
import { CLOSED_METADATA, shopMetadata } from "@/modules/shop/display";
import { getShopEnabled } from "@/modules/shop/queries";
import { CmsPage } from "@/modules/site/cms-page";
import { getPublishedPage } from "@/modules/site/queries";
import { renderers } from "@/modules/site/sections/shop.render";
import { cldStatic } from "@/lib/cloudinary-loader";
import { OpeningSoon } from "./_components/opening-soon";

export async function generateMetadata(): Promise<Metadata> {
  if (!(await getShopEnabled())) return CLOSED_METADATA;
  const seo = (await getPublishedPage("shop"))?.seo;
  return shopMetadata({
    title: seo?.title || "Shop",
    description: seo?.description || "Goods by shakilxvs, released in small Drops. Tees, shoes and digital files. Cash on delivery in Bangladesh.",
    path: "/",
    noindex: seo?.noindex,
    image: seo?.image ? cldStatic(seo.image.path) : undefined,
  });
}

/** Shop landing: copy and section order come from the page builder (Admin → Pages → Shop). */
export default async function ShopHome() {
  if (!(await getShopEnabled())) return <OpeningSoon />;
  return <CmsPage slug="shop" renderers={renderers} />;
}
