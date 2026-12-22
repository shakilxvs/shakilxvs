import type { Metadata } from "next";
import { CLOSED_METADATA, shopMetadata } from "@/modules/shop/display";
import { getShopEnabled } from "@/modules/shop/queries";
import { OpeningSoon } from "../_components/opening-soon";
import s from "../shop.module.css";
import { CartView } from "./cart-view";

export async function generateMetadata(): Promise<Metadata> {
  if (!(await getShopEnabled())) return CLOSED_METADATA;
  return shopMetadata({ title: "Cart", description: "Your cart at the shakilxvs shop.", path: "/cart", noindex: true });
}

export default async function CartPage() {
  if (!(await getShopEnabled())) return <OpeningSoon />;
  return (
    <section className={`w ${s.page}`} aria-labelledby="cart-h">
      <h1 id="cart-h" className={s.title}>
        Cart
      </h1>
      <CartView />
    </section>
  );
}
