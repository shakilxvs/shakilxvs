"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { Turnstile } from "@/components/forms/turnstile";
import { placeOrderAction, type CheckoutState } from "@/modules/shop/actions";
import { formatMoney } from "@/modules/shop/money";
import { LineThumb, usePricedCart } from "../_components/cart-lines";
import { ShopLink } from "../_components/shop-link";
import s from "../shop.module.css";

const INITIAL: CheckoutState = { status: "idle" };

function Field({
  name,
  label,
  error,
  hint,
  ...rest
}: { name: string; label: string; error?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = `co-${name}`;
  const describedBy = [error ? `${id}-err` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <label className="field" htmlFor={id}>
      {label}
      <input id={id} name={name} className="input" aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...rest} />
      {hint ? (
        <span id={`${id}-hint`} className={s.hint}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-err`} className={s.err}>
          {error}
        </span>
      ) : null}
    </label>
  );
}

/**
 * Checkout: contact, address (physical items only), delivery zone, cash on delivery.
 * Prices shown here are the server's; the action re-prices and rejects a total that moved.
 */
export function CheckoutForm({ termsHref }: { termsHref: string }) {
  const { lines, hydrated, view, closed } = usePricedCart();
  const [state, formAction, pending] = useActionState(placeOrderAction, INITIAL);
  const [zone, setZone] = useState("");
  const errRef = useRef<HTMLDivElement>(null);
  const fe = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.status === "error") errRef.current?.focus();
  }, [state]);

  if (closed) return <p className={s.empty}>The shop is closed right now.</p>;
  if (hydrated && !lines.length && (!view || !view.lines.length)) {
    return (
      <div className={s.emptyCart}>
        <p className={s.empty}>Your cart is empty.</p>
        <ShopLink href="/shop" className="btn bs">
          Back to the shop
        </ShopLink>
      </div>
    );
  }
  if (!view) return <p className={s.empty} aria-busy="true">Checking prices and stock…</p>;

  const physical = view.hasPhysical;
  const chosenZone = view.zones.find((z) => z.code === zone);
  const fee = physical ? (chosenZone?.fee ?? 0) : 0;
  const total = view.subtotal + fee;
  const free = total === 0;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    // Dispatched by hand so React does not clear the fields if the server asks for a fix.
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form className={s.cartGrid} onSubmit={onSubmit} noValidate>
      <div className={s.coMain}>
        {state.status === "error" ? (
          <div ref={errRef} tabIndex={-1} className={s.notice} role="alert">
            <p>{state.message}</p>
            {state.issues?.length ? (
              <ul>
                {state.issues.map((i, n) => (
                  <li key={n}>{i.message}</li>
                ))}
              </ul>
            ) : null}
            {state.issues?.length ? <ShopLink href="/shop/cart">Review your cart</ShopLink> : null}
          </div>
        ) : null}

        <fieldset className={s.coSet}>
          <legend className={s.coLegend}>Contact</legend>
          <Field name="name" label="Full name" autoComplete="name" required error={fe.name} />
          <div className={s.two}>
            <Field name="phone" label="Phone" type="tel" autoComplete="tel" inputMode="tel" required error={fe.phone} hint="We call to confirm before shipping." />
            <Field name="email" label="Email" type="email" autoComplete="email" required error={fe.email} hint="Your receipt and any downloads go here." />
          </div>
        </fieldset>

        {physical ? (
          <>
            <fieldset className={s.coSet}>
              <legend className={s.coLegend}>Delivery address</legend>
              <Field name="line1" label="Street address" autoComplete="address-line1" required error={fe.line1} />
              <div className={s.two}>
                <Field name="area" label="Area (optional)" autoComplete="address-line2" error={fe.area} />
                <Field name="city" label="City" autoComplete="address-level2" required error={fe.city} />
              </div>
              <div className={s.two}>
                <Field name="postcode" label="Postcode (optional)" autoComplete="postal-code" inputMode="numeric" error={fe.postcode} />
              </div>
            </fieldset>

            <fieldset className={s.coSet} aria-describedby={fe.zone ? "co-zone-err" : undefined}>
              <legend className={s.coLegend}>Delivery</legend>
              <div className={s.zones}>
                {view.zones.map((z) => (
                  <label key={z.code} className={s.zone}>
                    <input type="radio" name="zone" value={z.code} checked={zone === z.code} onChange={() => setZone(z.code)} required />
                    <span>
                      <strong>{z.name}</strong>
                      {z.eta ? <span className={s.lineSub}>{z.eta}</span> : null}
                    </span>
                    <span>{formatMoney(z.fee, view.currency)}</span>
                  </label>
                ))}
              </div>
              {fe.zone ? (
                <span id="co-zone-err" className={s.err}>
                  {fe.zone}
                </span>
              ) : null}
            </fieldset>
          </>
        ) : null}

        <fieldset className={s.coSet}>
          <legend className={s.coLegend}>Payment</legend>
          <div className={s.pay}>
            <strong>{free ? "Nothing to pay" : physical ? "Cash on delivery" : "Pay on confirmation"}</strong>
            <span className={s.lineSub}>
              {free
                ? "Your files are sent to your email as soon as you place the order."
                : physical
                  ? view.codNote || "Pay the courier in cash when your order arrives."
                  : "We'll contact you to arrange payment. Your files arrive by email once it's confirmed."}
            </span>
          </div>
        </fieldset>

        <label className="field" htmlFor="co-note">
          Order note (optional)
          <textarea id="co-note" name="note" className="input" rows={3} maxLength={500} style={{ padding: "12px 16px" }} />
        </label>

        <Honeypot />
        <input type="hidden" name="cart" value={JSON.stringify(view.lines.map((l) => ({ variantId: l.variantId, qty: l.qty })))} />
        <input type="hidden" name="expectedTotal" value={total} />
        <Turnstile />
      </div>

      <aside className={s.summary} aria-label="Order summary">
        <ul className={s.miniLines}>
          {view.lines.map((l) => (
            <li key={l.variantId}>
              <LineThumb image={l.image} name={l.productName} />
              <span>
                <strong>{l.productName}</strong>
                <span className={s.lineSub}>
                  {[l.variantLabel, l.qty > 1 ? `× ${l.qty}` : ""].filter(Boolean).join(" ")}
                </span>
              </span>
              <span>{l.lineTotal ? formatMoney(l.lineTotal, view.currency) : "Free"}</span>
            </li>
          ))}
        </ul>
        <dl>
          <div>
            <dt>Subtotal</dt>
            <dd>{formatMoney(view.subtotal, view.currency)}</dd>
          </div>
          {physical ? (
            <div>
              <dt>Delivery</dt>
              <dd>{chosenZone ? formatMoney(fee, view.currency) : "Choose a zone"}</dd>
            </div>
          ) : null}
          <div className={s.totalRow}>
            <dt>Total</dt>
            <dd>{formatMoney(total, view.currency)}</dd>
          </div>
        </dl>
        <button type="submit" className="btn bp" style={{ width: "100%" }} disabled={pending}>
          {pending ? "Placing order…" : free ? "Get it free" : "Place order"}
        </button>
        <p className={s.lineSub}>
          By ordering you agree to our <a href={termsHref}>terms</a>. We use your details only for this order.
        </p>
      </aside>
    </form>
  );
}
