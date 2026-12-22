import type { Metadata } from "next";
import { ParcelsDrawing } from "@/components/tech/glyphs";
import { closedMetadata, shopMetadata } from "@/modules/shop/display";
import { getShopVisible } from "@/modules/shop/queries";
import { getStrings } from "@/modules/site/site-queries";
import { pick } from "@/modules/site/strings";
import { CART_VIEW_KEYS } from "../_components/labels";
import { OpeningSoon } from "../_components/opening-soon";
import s from "../shop.module.css";
import { CartView } from "./cart-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getStrings();
  if (!(await getShopVisible())) return closedMetadata(t);
  return shopMetadata({ title: t["shop.cart.title"], description: t["shop.cart.meta_description"], path: "/cart", noindex: true });
}

export default async function CartPage() {
  if (!(await getShopVisible())) return <OpeningSoon />;
  const t = await getStrings();
  return (
    <section className={`w ${s.page}`} aria-labelledby="cart-h">
      <div className={s.pageHead}>
        <h1 id="cart-h" className={s.title}>
          {t["shop.cart.title"]}
        </h1>
      </div>
      <CartView labels={pick(t, [...CART_VIEW_KEYS])} art={<ParcelsDrawing className={s.emptyArt} />} />
    </section>
  );
}
