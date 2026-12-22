"use client";

import { useCart } from "./cart-store";
import { ShopLink } from "./shop-link";
import s from "../shop.module.css";

/** The masthead's cart link with the number of items. */
export function CartCount() {
  const lines = useCart();
  const count = lines.reduce((n, l) => n + l.qty, 0);
  return (
    <ShopLink href="/shop/cart" className={s.cartLink}>
      {/* One spoken name that starts with the visible word, so speech users can say "Cart" (WCAG 2.5.3). */}
      <span className="sr-only">{count ? `Cart, ${count} item${count === 1 ? "" : "s"}` : "Cart, empty"}</span>
      <span aria-hidden="true">Cart</span>
      <span className={s.cartNum} aria-hidden="true">
        {count}
      </span>
    </ShopLink>
  );
}
