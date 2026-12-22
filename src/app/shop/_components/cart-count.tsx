"use client";

import { fmt } from "@/modules/site/strings";
import { useCart } from "./cart-store";
import c from "./chrome.module.css";
import { CART_COUNT_KEYS, defaultsFor, type CartCountLabels } from "./labels";
import { ShopLink } from "./shop-link";

const DEFAULTS = defaultsFor(CART_COUNT_KEYS);

/**
 * The masthead's cart button with the number of items: quiet while empty, the accent button once
 * something is in it. Phones show a bag instead of the word. Labels from Admin → Texts.
 */
export function CartCount({ labels: L = DEFAULTS }: { labels?: CartCountLabels }) {
  const lines = useCart();
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const spoken = count ? fmt(L[count === 1 ? "shop.cart_link.aria_one" : "shop.cart_link.aria_many"], { count }) : L["shop.cart_link.aria_empty"];
  return (
    <ShopLink href="/shop/cart" className={c.cart} data-full={count > 0 || undefined}>
      {/* One spoken name that starts with the visible word, so speech users can say "Cart" (WCAG 2.5.3). */}
      <span className="sr-only">{spoken}</span>
      <svg className={c.bag} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 8.5h14l-1.2 11.5H6.2L5 8.5Z" />
        <path d="M9 8.5V7a3 3 0 0 1 6 0v1.5" />
      </svg>
      <span className={c.word} aria-hidden="true">
        {L["shop.cart_link.label"]}
      </span>
      <span className={c.num} aria-hidden="true">
        {count}
      </span>
    </ShopLink>
  );
}
