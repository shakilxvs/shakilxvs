"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Honeypot } from "@/components/forms/honeypot";
import { Turnstile } from "@/components/forms/turnstile";
import { placeOrderAction, type CheckoutState } from "@/modules/shop/actions";
import { formatMoney } from "@/modules/shop/money";
import { fmt } from "@/modules/site/strings";
import { LineThumb, usePricedCart } from "../_components/cart-lines";
import { CHECKOUT_KEYS, defaultsFor, type CheckoutLabels } from "../_components/labels";
import { ShopLink } from "../_components/shop-link";
import { CartSkeleton, EmptyCart } from "../cart/cart-view";
import s from "../shop.module.css";

const INITIAL: CheckoutState = { status: "idle" };
const DEFAULTS = defaultsFor(CHECKOUT_KEYS);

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
 * Labels from Admin → Texts.
 */
export function CheckoutForm({ termsHref, labels: L = DEFAULTS, art }: { termsHref: string; labels?: CheckoutLabels; art?: ReactNode }) {
  const { lines, hydrated, view, closed } = usePricedCart();
  const [state, formAction, pending] = useActionState(placeOrderAction, INITIAL);
  const [zone, setZone] = useState("");
  const errRef = useRef<HTMLDivElement>(null);
  const fe = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.status === "error") errRef.current?.focus();
  }, [state]);

  if (closed) return <p className={s.empty}>{L["shop.closed"]}</p>;
  if (hydrated && !lines.length && (!view || !view.lines.length)) {
    return <EmptyCart labels={L} art={art} />;
  }
  if (!view) return <CartSkeleton label={L["shop.cart.checking"]} lines={1} />;

  const physical = view.hasPhysical;
  const chosenZone = view.zones.find((z) => z.code === zone);
  const fee = physical ? (chosenZone?.fee ?? 0) : 0;
  const total = view.subtotal + fee;
  const free = total === 0;
  // Step numbers in the legends (decorative): contact, then address and delivery for parcels, then payment.
  const step = (n: number) => (
    <span className={s.step} aria-hidden="true">
      {n}
    </span>
  );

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
            {state.issues?.length ? <ShopLink href="/shop/cart">{L["shop.checkout.review_cart"]}</ShopLink> : null}
          </div>
        ) : null}

        <fieldset className={s.coSet}>
          <legend className={s.coLegend}>
            {step(1)}
            {L["shop.checkout.contact"]}
          </legend>
          <Field name="name" label={L["shop.checkout.name"]} autoComplete="name" required error={fe.name} />
          <div className={s.two}>
            <Field
              name="phone"
              label={L["shop.checkout.phone"]}
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              required
              error={fe.phone}
              hint={L["shop.checkout.phone_hint"]}
            />
            <Field
              name="email"
              label={L["shop.checkout.email"]}
              type="email"
              autoComplete="email"
              required
              error={fe.email}
              hint={L["shop.checkout.email_hint"]}
            />
          </div>
        </fieldset>

        {physical ? (
          <>
            <fieldset className={s.coSet}>
              <legend className={s.coLegend}>
                {step(2)}
                {L["shop.checkout.address"]}
              </legend>
              <Field name="line1" label={L["shop.checkout.line1"]} autoComplete="address-line1" required error={fe.line1} />
              <div className={s.two}>
                <Field name="area" label={L["shop.checkout.area"]} autoComplete="address-line2" error={fe.area} />
                <Field name="city" label={L["shop.checkout.city"]} autoComplete="address-level2" required error={fe.city} />
              </div>
              <div className={s.two}>
                <Field name="postcode" label={L["shop.checkout.postcode"]} autoComplete="postal-code" inputMode="numeric" error={fe.postcode} />
              </div>
            </fieldset>

            <fieldset className={s.coSet} aria-describedby={fe.zone ? "co-zone-err" : undefined}>
              <legend className={s.coLegend}>
                {step(3)}
                {L["shop.checkout.delivery"]}
              </legend>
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
          <legend className={s.coLegend}>
            {step(physical ? 4 : 2)}
            {L["shop.checkout.payment"]}
          </legend>
          <div className={s.pay}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              {physical && !free ? (
                <>
                  <rect x="2.5" y="6.5" width="19" height="11" rx="2" />
                  <circle cx="12" cy="12" r="2.6" />
                </>
              ) : (
                <path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14" strokeLinecap="round" />
              )}
            </svg>
            <strong>{free ? L["shop.checkout.pay_free_title"] : physical ? L["shop.checkout.pay_cod_title"] : L["shop.checkout.pay_later_title"]}</strong>
            <span className={s.lineSub}>
              {free
                ? L["shop.checkout.pay_free_text"]
                : physical
                  ? view.codNote || L["shop.checkout.pay_cod_text"]
                  : L["shop.checkout.pay_later_text"]}
            </span>
          </div>
        </fieldset>

        <div className={s.coSet}>
          <label className={`field ${s.note}`} htmlFor="co-note">
            {L["shop.checkout.note"]}
            <textarea id="co-note" name="note" className="input" rows={3} maxLength={500} />
          </label>
        </div>

        <Honeypot />
        <input type="hidden" name="cart" value={JSON.stringify(view.lines.map((l) => ({ variantId: l.variantId, qty: l.qty })))} />
        <input type="hidden" name="expectedTotal" value={total} />
        <Turnstile />
      </div>

      <aside className={s.summary} aria-label={L["shop.summary.aria"]}>
        <ul className={s.miniLines}>
          {view.lines.map((l) => (
            <li key={l.variantId}>
              <LineThumb image={l.image} name={l.productName} />
              <span>
                <strong>{l.productName}</strong>
                <span className={s.lineSub}>
                  {[l.variantLabel, l.qty > 1 ? fmt(L["shop.checkout.qty"], { qty: l.qty }) : ""].filter(Boolean).join(" ")}
                </span>
              </span>
              <span>{l.lineTotal ? formatMoney(l.lineTotal, view.currency) : L["shop.free"]}</span>
            </li>
          ))}
        </ul>
        <dl>
          <div>
            <dt>{L["shop.summary.subtotal"]}</dt>
            <dd>{formatMoney(view.subtotal, view.currency)}</dd>
          </div>
          {physical ? (
            <div>
              <dt>{L["shop.summary.delivery"]}</dt>
              <dd>{chosenZone ? formatMoney(fee, view.currency) : L["shop.checkout.choose_zone"]}</dd>
            </div>
          ) : null}
          <div className={s.totalRow}>
            <dt>{L["shop.summary.total"]}</dt>
            <dd>{formatMoney(total, view.currency)}</dd>
          </div>
        </dl>
        <button type="submit" className="btn bp" disabled={pending}>
          {pending ? L["shop.checkout.placing"] : free ? L["shop.checkout.submit_free"] : L["shop.checkout.submit"]}
        </button>
        <p className={s.terms}>
          {L["shop.checkout.terms_before"]} <a href={termsHref}>{L["shop.checkout.terms_link"]}</a>
          {L["shop.checkout.terms_after"]}
        </p>
      </aside>
    </form>
  );
}
