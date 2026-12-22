"use client";

import { useEffect, useState, useTransition } from "react";
import { CldImage } from "@/components/ui/cld-image";
import { pastel, type PastelIndex } from "@/components/ui/pastel";
import { priceCartAction, type PricedCartView } from "@/modules/shop/actions";
import type { CartLine } from "@/modules/shop/cart";
import s from "../shop.module.css";
import { useCart, useHydrated, writeCart } from "./cart-store";

export type CartPricing = { view: PricedCartView | null; closed: boolean; pending: boolean; notices: string[] };

/**
 * Prices the browser cart on the server whenever it changes, and writes back the corrected
 * cart (sold-out lines dropped, quantities cut to stock) so the two never drift apart.
 */
export function usePricedCart(): CartPricing & { lines: CartLine[]; hydrated: boolean } {
  const lines = useCart();
  const hydrated = useHydrated();
  const [view, setView] = useState<PricedCartView | null>(null);
  const [closed, setClosed] = useState(false);
  // What the server changed; kept after the corrected cart is priced again (which has no issues).
  const [notices, setNotices] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const key = JSON.stringify(lines);

  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    start(async () => {
      const res = await priceCartAction(JSON.parse(key) as CartLine[]);
      if (!live) return;
      if ("closed" in res) {
        setClosed(true);
        return;
      }
      setView(res);
      if (res.issues.length) setNotices(res.issues.map((i) => i.message));
      const fixed = res.lines.map((l) => ({ variantId: l.variantId, qty: l.qty }));
      if (JSON.stringify(fixed) !== key) writeCart(fixed);
    });
    return () => {
      live = false;
    };
  }, [key, hydrated]);

  return { lines, hydrated, view, closed, pending, notices };
}

/** A line's small photo (or its pastel initial), 4:5. Decorative: the name beside it is the link. */
export function LineThumb({ image, name }: { image: { path: string; alt: string; width: number; height: number } | null; name: string }) {
  if (!image) {
    return (
      <span className={`${s.thumb} pastel`} style={pastel(((hash(name) % 6) + 1) as PastelIndex)} aria-hidden="true">
        {name.slice(0, 1)}
      </span>
    );
  }
  return (
    <span className={s.thumb}>
      <CldImage path={image.path} alt="" width={76} height={95} crop="c_fill,ar_4:5,g_auto" />
    </span>
  );
}

function hash(text: string): number {
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}
