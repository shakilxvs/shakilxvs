import type { Metadata } from "next";
import { closedMetadata, shopMetadata } from "@/modules/shop/display";
import { getShopEnabled } from "@/modules/shop/queries";
import { CmsPage } from "@/modules/site/cms-page";
import { getPublishedPage } from "@/modules/site/queries";
import { getStrings } from "@/modules/site/site-queries";
import { renderers } from "@/modules/site/sections/shop.render";
import { cldStatic } from "@/lib/cloudinary-loader";
import { OpeningSoon } from "./_components/opening-soon";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getStrings();
  if (!(await getShopEnabled())) return closedMetadata(t);
  const seo = (await getPublishedPage("shop"))?.seo;
  return shopMetadata({
    title: seo?.title || t["shop.meta.title"],
    description: seo?.description || t["shop.meta.description"],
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
