"use client";

import { MAX_QTY } from "@/modules/shop/cart";
import { formatMoney } from "@/modules/shop/money";
import { LineThumb, usePricedCart } from "../_components/cart-lines";
import { setQty } from "../_components/cart-store";
import { ShopLink } from "../_components/shop-link";
import s from "../shop.module.css";

/** The cart: lines priced by the server, quantity steppers, and the way to checkout. */
export function CartView() {
  const { lines, hydrated, view, closed, notices } = usePricedCart();

  if (closed) return <p className={s.empty}>The shop is closed right now.</p>;
  if (hydrated && !lines.length && (!view || !view.lines.length)) {
    return (
      <div className={s.emptyCart}>
        {notices.length ? <Issues messages={notices} /> : null}
        <p className={s.empty}>Your cart is empty.</p>
        <ShopLink href="/shop" className="btn bs">
          Back to the shop
        </ShopLink>
      </div>
    );
  }
  if (!view) return <p className={s.empty} aria-busy="true">Checking prices and stock…</p>;

  return (
    <div className={s.cartGrid}>
      <div>
        {notices.length ? <Issues messages={notices} /> : null}
        <ul className={s.lines}>
          {view.lines.map((l) => (
            <li key={l.variantId} className={s.line}>
              <LineThumb image={l.image} name={l.productName} />
              <div className={s.lineInfo}>
                <ShopLink href={`/shop/${l.slug}`} className={s.lineName}>
                  {l.productName}
                </ShopLink>
                {l.variantLabel ? <span className={s.lineSub}>{l.variantLabel}</span> : null}
                <span className={s.lineSub}>{l.unitPrice ? formatMoney(l.unitPrice, view.currency) : "Free"} each</span>
              </div>
              <div className={s.lineQty}>
                {l.type === "digital" ? (
                  <span className={s.lineSub}>1</span>
                ) : (
                  <div className={s.stepper} role="group" aria-label={`Quantity of ${l.productName}`}>
                    <button type="button" onClick={() => setQty(l.variantId, l.qty - 1)} aria-label="One less">
                      −
                    </button>
                    <span aria-live="polite">{l.qty}</span>
                    <button type="button" onClick={() => setQty(l.variantId, l.qty + 1)} aria-label="One more" disabled={l.qty >= MAX_QTY}>
                      +
                    </button>
                  </div>
                )}
                <button type="button" className={s.remove} onClick={() => setQty(l.variantId, 0)}>
                  Remove<span className="sr-only"> {l.productName}</span>
                </button>
              </div>
              <span className={s.lineTotal}>{l.lineTotal ? formatMoney(l.lineTotal, view.currency) : "Free"}</span>
            </li>
          ))}
        </ul>
      </div>
      <aside className={s.summary} aria-label="Order summary">
        <dl>
          <div>
            <dt>Subtotal</dt>
            <dd>{formatMoney(view.subtotal, view.currency)}</dd>
          </div>
          {view.hasPhysical ? (
            <div>
              <dt>Delivery</dt>
              <dd>Chosen at checkout</dd>
            </div>
          ) : null}
        </dl>
        <ShopLink href="/shop/checkout" className="btn bp" style={{ width: "100%" }}>
          Checkout
        </ShopLink>
        <p className={s.lineSub}>{view.hasPhysical ? "Pay cash when it arrives." : "No payment needed for free files."}</p>
      </aside>
    </div>
  );
}

function Issues({ messages }: { messages: string[] }) {
  return (
    <div className={s.notice} role="status">
      <p>Your cart was updated:</p>
      <ul>
        {messages.map((m, i) => (
          <li key={i}>{m}</li>
        ))}
      </ul>
    </div>
  );
}
