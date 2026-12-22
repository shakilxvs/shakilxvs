"use client";

import { MAX_QTY } from "@/modules/shop/cart";
import { formatMoney } from "@/modules/shop/money";
import { fmt } from "@/modules/site/strings";
import { LineThumb, usePricedCart } from "../_components/cart-lines";
import { setQty } from "../_components/cart-store";
import { CART_VIEW_KEYS, defaultsFor, type CartViewLabels } from "../_components/labels";
import { ShopLink } from "../_components/shop-link";
import s from "../shop.module.css";

const DEFAULTS = defaultsFor(CART_VIEW_KEYS);

/** The cart: lines priced by the server, quantity steppers, and the way to checkout. Labels from Admin → Texts. */
export function CartView({ labels: L = DEFAULTS }: { labels?: CartViewLabels }) {
  const { lines, hydrated, view, closed, notices } = usePricedCart();
  const price = (n: number, currency: string) => (n ? formatMoney(n, currency) : L["shop.free"]);

  if (closed) return <p className={s.empty}>{L["shop.closed"]}</p>;
  if (hydrated && !lines.length && (!view || !view.lines.length)) {
    return (
      <div className={s.emptyCart}>
        {notices.length ? <Issues messages={notices} title={L["shop.cart.updated"]} /> : null}
        <p className={s.empty}>{L["shop.cart.empty"]}</p>
        <ShopLink href="/shop" className="btn bs">
          {L["shop.cart.back"]}
        </ShopLink>
      </div>
    );
  }
  if (!view) return <p className={s.empty} aria-busy="true">{L["shop.cart.checking"]}</p>;

  return (
    <div className={s.cartGrid}>
      <div>
        {notices.length ? <Issues messages={notices} title={L["shop.cart.updated"]} /> : null}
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
                {l.type === "digital" ? (
                  <span className={s.lineSub}>1</span>
                ) : (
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
        <ShopLink href="/shop/checkout" className="btn bp" style={{ width: "100%" }}>
          {L["shop.cart.checkout"]}
        </ShopLink>
        <p className={s.lineSub}>{view.hasPhysical ? L["shop.cart.pay_cod"] : L["shop.cart.pay_free"]}</p>
      </aside>
    </div>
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
