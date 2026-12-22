import type { Metadata } from "next";
import { ParcelsDrawing } from "@/components/tech/glyphs";
import { siteUrl } from "@/lib/site-url";
import { closedMetadata, shopMetadata } from "@/modules/shop/display";
import { getShopVisible } from "@/modules/shop/queries";
import { getStrings } from "@/modules/site/site-queries";
import { pick } from "@/modules/site/strings";
import { CHECKOUT_KEYS } from "../_components/labels";
import { OpeningSoon } from "../_components/opening-soon";
import s from "../shop.module.css";
import { CheckoutForm } from "./checkout-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getStrings();
  if (!(await getShopVisible())) return closedMetadata(t);
  return shopMetadata({ title: t["shop.checkout.title"], description: t["shop.checkout.meta_description"], path: "/checkout", noindex: true });
}

export default async function CheckoutPage() {
  if (!(await getShopVisible())) return <OpeningSoon />;
  const t = await getStrings();
  return (
    <section className={`w ${s.page}`} aria-labelledby="co-h">
      <div className={s.pageHead}>
        <h1 id="co-h" className={s.title}>
          {t["shop.checkout.title"]}
        </h1>
      </div>
      <CheckoutForm termsHref={`${siteUrl()}/terms`} labels={pick(t, [...CHECKOUT_KEYS])} art={<ParcelsDrawing className={s.emptyArt} />} />
    </section>
  );
}
