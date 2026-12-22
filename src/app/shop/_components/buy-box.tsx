"use client";

import { useState } from "react";
import { MAX_QTY } from "@/modules/shop/cart";
import type { ShopVariant } from "@/modules/shop/repo";
import { addToCart } from "./cart-store";
import { ShopLink } from "./shop-link";
import s from "../shop.module.css";

const STATE: Record<ShopVariant["state"], string> = { unlimited: "Available", in: "In stock", low: "Only a few left", out: "Sold out" };

function stockLine(v: ShopVariant) {
  if (v.state === "low" && v.stock !== null) return `Only ${v.stock} left`;
  return STATE[v.state];
}

/**
 * Size and colour picker with stock state, quantity and "Add to cart". A product with a single
 * variant (or a digital one) shows no picker. Sold-out choices stay visible but can't be picked.
 */
export function BuyBox({ variants, digital, productName }: { variants: ShopVariant[]; digital: boolean; productName: string }) {
  const sizes = [...new Set(variants.map((v) => v.size).filter(Boolean))];
  const colours = [...new Set(variants.map((v) => v.colour).filter(Boolean))];
  const firstOpen = variants.find((v) => v.state !== "out") ?? variants[0];
  const [size, setSize] = useState(firstOpen?.size ?? "");
  const [colour, setColour] = useState(firstOpen?.colour ?? "");
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const chosen = variants.find((v) => v.size === size && v.colour === colour) ?? (variants.length === 1 ? variants[0] : undefined);
  const out = !chosen || chosen.state === "out";
  const maxQty = digital ? 1 : Math.min(MAX_QTY, chosen?.stock ?? MAX_QTY);

  const stateOf = (pick: { size?: string; colour?: string }) => {
    const v = variants.find((x) => x.size === (pick.size ?? size) && x.colour === (pick.colour ?? colour));
    return v?.state ?? "out";
  };

  function add() {
    if (!chosen || out) return;
    addToCart(chosen.id, digital ? 1 : Math.min(qty, maxQty));
    setAdded(true);
  }

  return (
    <div className={s.buy}>
      {sizes.length > 1 || (sizes.length === 1 && variants.length > 1) ? (
        <fieldset className={s.pick}>
          <legend>Size</legend>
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
                  {st === "out" ? <span className="sr-only"> (sold out)</span> : null}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}
      {colours.length > 1 ? (
        <fieldset className={s.pick}>
          <legend>Colour</legend>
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
                  {st === "out" ? <span className="sr-only"> (sold out)</span> : null}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : colours.length === 1 ? (
        <p className={s.fixed}>Colour: {colours[0]}</p>
      ) : null}

      <p className={s.stockLine} aria-live="polite" data-state={chosen?.state ?? "out"}>
        {digital ? "Digital download, sent by email" : chosen ? stockLine(chosen) : "Not available in this combination"}
      </p>

      <div className={s.addRow}>
        {!digital && !out ? (
          <label className={s.qty}>
            <span className="sr-only">Quantity</span>
            <select value={qty} onChange={(e) => setQty(Number(e.target.value))} className="input">
              {Array.from({ length: Math.max(maxQty, 1) }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <button type="button" className="btn bp" onClick={add} disabled={out} aria-describedby="buy-status">
          {out ? "Sold out" : "Add to cart"}
        </button>
      </div>
      <p id="buy-status" role="status" className={s.added}>
        {added ? (
          <>
            {productName} is in your cart. <ShopLink href="/shop/cart">View cart</ShopLink>
          </>
        ) : null}
      </p>
    </div>
  );
}
