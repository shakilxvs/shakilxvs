"use client";

import { useId, useState } from "react";
import { MAX_QTY, sortSizes } from "@/modules/shop/cart";
import type { ShopVariant } from "@/modules/shop/repo";
import { fmt } from "@/modules/site/strings";
import { addToCart, useCart } from "./cart-store";
import { BUY_BOX_KEYS, defaultsFor, type BuyBoxLabels } from "./labels";
import { QtyStepper } from "./qty-stepper";
import { ShopLink } from "./shop-link";
import s from "../shop.module.css";

const DEFAULTS = defaultsFor(BUY_BOX_KEYS);

function stockLine(v: ShopVariant, L: BuyBoxLabels) {
  if (v.state === "low" && v.stock !== null) return fmt(L["shop.buy.only_left"], { count: v.stock });
  return L[`shop.stock.${v.state}`];
}

/**
 * Size and colour picker with stock state, quantity and "Add to cart". A product with a single
 * variant (or a digital one) shows no picker. Sold-out choices stay visible and can be picked
 * (the button then says Sold out). The quantity stops at what is in stock, less what the cart
 * already holds. Sizes read S, M, L, XL whatever order they were added in. Labels from Admin → Texts.
 */
export function BuyBox({
  variants,
  digital,
  productName,
  labels: L = DEFAULTS,
}: {
  variants: ShopVariant[];
  digital: boolean;
  productName: string;
  labels?: BuyBoxLabels;
}) {
  const sizes = sortSizes([...new Set(variants.map((v) => v.size).filter(Boolean))]);
  const colours = [...new Set(variants.map((v) => v.colour).filter(Boolean))];
  const firstOpen = variants.find((v) => v.state !== "out") ?? variants[0];
  const [size, setSize] = useState(firstOpen?.size ?? "");
  const [colour, setColour] = useState(firstOpen?.colour ?? "");
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const cart = useCart();
  const qtyLabel = useId();

  const chosen = variants.find((v) => v.size === size && v.colour === colour) ?? (variants.length === 1 ? variants[0] : undefined);
  const out = !chosen || chosen.state === "out";
  const inCart = cart.find((l) => l.variantId === chosen?.id)?.qty ?? 0;
  const limit = digital ? 1 : Math.min(MAX_QTY, chosen?.stock ?? MAX_QTY);
  // What can still go in: the cart caps each line at the stock (and at MAX_QTY).
  const maxQty = Math.max(0, limit - (digital ? 0 : inCart));
  const full = !digital && !out && maxQty === 0;
  const amount = Math.min(qty, Math.max(maxQty, 1));

  const stateOf = (pick: { size?: string; colour?: string }) => {
    const v = variants.find((x) => x.size === (pick.size ?? size) && x.colour === (pick.colour ?? colour));
    return v?.state ?? "out";
  };

  function add() {
    if (!chosen || out || full) return;
    addToCart(chosen.id, digital ? 1 : amount);
    setAdded(true);
    setQty(1);
  }

  return (
    <div className={s.buy}>
      {sizes.length > 1 || (sizes.length === 1 && variants.length > 1) ? (
        <fieldset className={s.pick}>
          <legend>{L["shop.buy.size"]}</legend>
          <div className={s.opts}>
            {sizes.map((z) => {
              const st = stateOf({ size: z });
              return (
                <button
                  key={z}
                  type="button"
                  className={s.opt}
                  aria-pressed={size === z}
                  data-out={st === "out" || undefined}
                  onClick={() => {
                    setSize(z);
                    setAdded(false);
                    setQty(1);
                  }}
                >
                  {z}
                  {st === "out" ? <span className="sr-only"> {L["shop.buy.sold_out_suffix"]}</span> : null}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}
      {colours.length > 1 ? (
        <fieldset className={s.pick}>
          <legend>{L["shop.buy.colour"]}</legend>
          <div className={s.opts}>
            {colours.map((c) => {
              const st = stateOf({ colour: c });
              return (
                <button
                  key={c}
                  type="button"
                  className={s.opt}
                  aria-pressed={colour === c}
                  data-out={st === "out" || undefined}
                  onClick={() => {
                    setColour(c);
                    setAdded(false);
                    setQty(1);
                  }}
                >
                  {c}
                  {st === "out" ? <span className="sr-only"> {L["shop.buy.sold_out_suffix"]}</span> : null}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : colours.length === 1 ? (
        <p className={s.fixed}>{fmt(L["shop.buy.colour_fixed"], { colour: colours[0] })}</p>
      ) : null}

      <p className={s.stockLine} aria-live="polite" data-state={chosen?.state ?? "out"}>
        {digital ? L["shop.buy.digital"] : chosen ? stockLine(chosen, L) : L["shop.buy.unavailable"]}
      </p>

      <div className={s.addRow}>
        {!digital && !out && !full ? (
          <div className={s.qty}>
            <span id={qtyLabel}>{L["shop.buy.quantity"]}</span>
            <QtyStepper
              value={amount}
              onChange={setQty}
              max={Math.max(maxQty, 1)}
              labelledBy={qtyLabel}
              less={L["shop.qty.less"]}
              more={L["shop.qty.more"]}
              size="lg"
            />
          </div>
        ) : null}
        <button type="button" className={`btn bp ${s.addBtn}`} onClick={add} disabled={out || full} aria-describedby="buy-status">
          {out ? L["shop.stock.out"] : L["shop.buy.add"]}
        </button>
      </div>
      {!digital && !out && (full || (maxQty > 1 && amount >= maxQty)) ? (
        <p className={s.qtyNote} role="status">
          {full && chosen?.stock !== null && (chosen?.stock ?? 0) <= MAX_QTY ? fmt(L["shop.buy.in_cart"], { count: limit }) : fmt(L["shop.qty.limit"], { count: full ? limit : maxQty })}
        </p>
      ) : null}
      <p id="buy-status" role="status" className={s.added}>
        {added ? (
          <>
            {fmt(L["shop.buy.added"], { name: productName })} <ShopLink href="/shop/cart">{L["shop.buy.view_cart"]}</ShopLink>
          </>
        ) : null}
      </p>
    </div>
  );
}
