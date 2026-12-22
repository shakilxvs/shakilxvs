"use client";

import type { ReactNode } from "react";
import { MAX_QTY } from "@/modules/shop/cart";
import { formatMoney } from "@/modules/shop/money";
import { fmt } from "@/modules/site/strings";
import { LineThumb, usePricedCart } from "../_components/cart-lines";
import { setQty } from "../_components/cart-store";
import { CART_VIEW_KEYS, defaultsFor, type CartViewLabels } from "../_components/labels";
import { ShopLink } from "../_components/shop-link";
import s from "../shop.module.css";

const DEFAULTS = defaultsFor(CART_VIEW_KEYS);

/**
 * The cart: lines priced by the server, quantity steppers, and the way to checkout. While prices
 * load it shows the shape of what is coming. Labels from Admin → Texts; `art` is the empty
 * cart's drawing (rendered on the server).
 */
export function CartView({ labels: L = DEFAULTS, art }: { labels?: CartViewLabels; art?: ReactNode }) {
  const { lines, hydrated, view, closed, notices } = usePricedCart();
  const price = (n: number, currency: string) => (n ? formatMoney(n, currency) : L["shop.free"]);

  if (closed) return <p className={s.empty}>{L["shop.closed"]}</p>;
  if (hydrated && !lines.length && (!view || !view.lines.length)) {
    return (
      <div className={s.stack}>
        {notices.length ? <Issues messages={notices} title={L["shop.cart.updated"]} /> : null}
        <EmptyCart labels={L} art={art} />
      </div>
    );
  }
  if (!view) return <CartSkeleton label={L["shop.cart.checking"]} />;

  return (
    <div className={s.cartGrid}>
      <div className={s.stack}>
        {notices.length ? <Issues messages={notices} title={L["shop.cart.updated"]} /> : null}
        <div className={s.panel}>
          <ul className={s.lines}>
            {view.lines.map((l) => (
              <li key={l.variantId} className={s.line}>
                <LineThumb image={l.image} name={l.productName} />
                <div className={s.lineInfo}>
                  <ShopLink href={`/shop/${l.slug}`} className={s.lineName}>
                    {l.productName}
                  </ShopLink>
                  {l.variantLabel ? <span className={s.lineSub}>{l.variantLabel}</span> : null}
                  <span className={s.lineSub}>{fmt(L["shop.cart.each"], { price: price(l.unitPrice, view.currency) })}</span>
                </div>
                <div className={s.lineQty}>
                  {l.type === "digital" ? null : (
                    <div className={s.stepper} role="group" aria-label={fmt(L["shop.cart.qty_aria"], { name: l.productName })}>
                      <button type="button" onClick={() => setQty(l.variantId, l.qty - 1)} aria-label={L["shop.cart.less"]}>
                        −
                      </button>
                      <span aria-live="polite">{l.qty}</span>
                      <button type="button" onClick={() => setQty(l.variantId, l.qty + 1)} aria-label={L["shop.cart.more"]} disabled={l.qty >= MAX_QTY}>
                        +
                      </button>
                    </div>
                  )}
                  <button type="button" className={s.remove} onClick={() => setQty(l.variantId, 0)}>
                    {L["shop.cart.remove"]}
                    <span className="sr-only"> {l.productName}</span>
                  </button>
                </div>
                <span className={s.lineTotal}>{price(l.lineTotal, view.currency)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <aside className={s.summary} aria-label={L["shop.summary.aria"]}>
        <dl>
          <div>
            <dt>{L["shop.summary.subtotal"]}</dt>
            <dd>{formatMoney(view.subtotal, view.currency)}</dd>
          </div>
          {view.hasPhysical ? (
            <div>
              <dt>{L["shop.summary.delivery"]}</dt>
              <dd>{L["shop.cart.delivery_later"]}</dd>
            </div>
          ) : null}
        </dl>
        <ShopLink href="/shop/checkout" className="btn bp">
          {L["shop.cart.checkout"]}
        </ShopLink>
        <p className={s.reassure}>
          <CheckIcon />
          {view.hasPhysical ? L["shop.cart.pay_cod"] : L["shop.cart.pay_free"]}
        </p>
      </aside>
      {/* After the summary in reading order, so phones reach Checkout first. */}
        <ShopLink href="/shop" className={`btn bl ${s.back}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          {L["shop.cart.back"]}
        </ShopLink>
    </div>
  );
}

/** Nothing in the cart: a small drawing, a line, and the way back to the shop. */
export function EmptyCart({ labels: L, art }: { labels: Pick<CartViewLabels, "shop.cart.empty" | "shop.cart.empty_hint" | "shop.cart.back">; art?: ReactNode }) {
  return (
    <div className={s.emptyState}>
      <div className={s.emptyCopy}>
        <h2>{L["shop.cart.empty"]}</h2>
        <p>{L["shop.cart.empty_hint"]}</p>
        <ShopLink href="/shop" className="btn bp">
          {L["shop.cart.back"]}
        </ShopLink>
      </div>
      {art}
    </div>
  );
}

/** The cart's shape while the server prices it: two lines and the summary, same sizes as the real thing. */
export function CartSkeleton({ label, lines = 2 }: { label: string; lines?: number }) {
  return (
    <div className={s.cartGrid} aria-busy="true">
      <p className="sr-only" role="status">
        {label}
      </p>
      <div className={s.panel} aria-hidden="true">
        <ul className={s.lines}>
          {Array.from({ length: lines }, (_, i) => (
            <li key={i} className={s.line}>
              <span className={`${s.thumb} ${s.sk}`} />
              <span className={s.lineInfo}>
                <span className={`${s.sk} ${s.skText}`} style={{ width: "60%", height: 20 }} />
                <span className={`${s.sk} ${s.skText}`} style={{ width: "36%" }} />
              </span>
              <span className={s.lineQty}>
                <span className={s.sk} style={{ width: 116, height: 44, borderRadius: 10 }} />
              </span>
              <span className={`${s.sk} ${s.skText} ${s.lineTotal}`} />
            </li>
          ))}
        </ul>
      </div>
      <div className={s.summary} aria-hidden="true">
        <span className={`${s.sk} ${s.skText}`} style={{ width: "100%" }} />
        <span className={`${s.sk} ${s.skText}`} style={{ width: "70%" }} />
        <span className={`${s.sk} ${s.skBtn}`} />
      </div>
    </div>
  );
}

export function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Issues({ messages, title }: { messages: string[]; title: string }) {
  return (
    <div className={s.notice} role="status">
      <p>{title}</p>
      <ul>
        {messages.map((m, i) => (
          <li key={i}>{m}</li>
        ))}
      </ul>
    </div>
  );
}
