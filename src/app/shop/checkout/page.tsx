import type { Metadata } from "next";
import { siteUrl } from "@/lib/site-url";
import { CLOSED_METADATA, shopMetadata } from "@/modules/shop/display";
import { getShopEnabled } from "@/modules/shop/queries";
import { OpeningSoon } from "../_components/opening-soon";
import s from "../shop.module.css";
import { CheckoutForm } from "./checkout-form";

export async function generateMetadata(): Promise<Metadata> {
  if (!(await getShopEnabled())) return CLOSED_METADATA;
  return shopMetadata({ title: "Checkout", description: "Checkout at the shakilxvs shop.", path: "/checkout", noindex: true });
}

export default async function CheckoutPage() {
  if (!(await getShopEnabled())) return <OpeningSoon />;
  return (
    <section className={`w ${s.page}`} aria-labelledby="co-h">
      <h1 id="co-h" className={s.title}>
        Checkout
      </h1>
      <CheckoutForm termsHref={`${siteUrl()}/terms`} />
    </section>
  );
}
