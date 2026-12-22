"use client";

import { fmt } from "@/modules/site/strings";
import { useCart } from "./cart-store";
import { CART_COUNT_KEYS, defaultsFor, type CartCountLabels } from "./labels";
import { ShopLink } from "./shop-link";
import s from "../shop.module.css";

const DEFAULTS = defaultsFor(CART_COUNT_KEYS);

/** The masthead's cart link with the number of items. Labels from Admin → Texts. */
export function CartCount({ labels: L = DEFAULTS }: { labels?: CartCountLabels }) {
  const lines = useCart();
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const spoken = count ? fmt(L[count === 1 ? "shop.cart_link.aria_one" : "shop.cart_link.aria_many"], { count }) : L["shop.cart_link.aria_empty"];
  return (
    <ShopLink href="/shop/cart" className={s.cartLink}>
      {/* One spoken name that starts with the visible word, so speech users can say "Cart" (WCAG 2.5.3). */}
      <span className="sr-only">{spoken}</span>
      <span aria-hidden="true">{L["shop.cart_link.label"]}</span>
      <span className={s.cartNum} aria-hidden="true">
        {count}
      </span>
    </ShopLink>
  );
}
