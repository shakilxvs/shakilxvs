"use client";

import { useSyncExternalStore } from "react";
import { MAX_LINES, MAX_QTY, type CartLine } from "@/modules/shop/cart";

/**
 * The cart lives in localStorage (no cookie, no account). It holds only variant ids and
 * quantities; names, prices and stock always come back from the server (priceCartAction).
 */
const KEY = "sx-cart";
const EVENT = "sx-cart";
const EMPTY: CartLine[] = [];

let cache: { raw: string | null; lines: CartLine[] } = { raw: null, lines: EMPTY };

function parse(raw: string | null): CartLine[] {
  if (!raw) return EMPTY;
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return EMPTY;
    return data
      .filter((l): l is CartLine => !!l && typeof l.variantId === "string" && Number.isInteger(l.qty))
      .map((l) => ({ variantId: l.variantId, qty: Math.min(Math.max(l.qty, 1), MAX_QTY) }))
      .slice(0, MAX_LINES);
  } catch {
    return EMPTY;
  }
}

export function readCart(): CartLine[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    raw = null;
  }
  if (raw !== cache.raw) cache = { raw, lines: parse(raw) };
  return cache.lines;
}

export function writeCart(lines: CartLine[]) {
  try {
    if (lines.length) window.localStorage.setItem(KEY, JSON.stringify(lines));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Private mode or storage full: the cart just won't persist.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function addToCart(variantId: string, qty = 1) {
  const lines = readCart();
  const found = lines.find((l) => l.variantId === variantId);
  const next = found
    ? lines.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(l.qty + qty, MAX_QTY) } : l))
    : [...lines, { variantId, qty: Math.min(qty, MAX_QTY) }].slice(-MAX_LINES);
  writeCart(next);
}

export function setQty(variantId: string, qty: number) {
  writeCart(
    readCart()
      .map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(Math.max(qty, 0), MAX_QTY) } : l))
      .filter((l) => l.qty > 0),
  );
}

export function clearCart() {
  writeCart([]);
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** The cart lines; empty on the server and in the first client render. */
export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, readCart, () => EMPTY);
}

/** True once the browser cart has been read (avoids flashing "empty" before hydration). */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
