import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { formatMoney } from "./money";
import type { StockState } from "./repo";
import { shopUrl } from "./urls";

/** Words the shop uses, in one place (the grid, product page, cart and admin). */
export const STOCK_LABEL: Record<StockState, string> = {
  unlimited: "Available",
  in: "In stock",
  low: "Only a few left",
  out: "Sold out",
};

export const TYPE_LABEL = { physical: "Goods", digital: "Digital" } as const;

/** "Free" for free products, otherwise the formatted price. */
export function priceLabel(p: { pricing: "free" | "paid"; price: number }, currency: string) {
  return p.pricing === "free" || p.price === 0 ? "Free" : formatMoney(p.price, currency);
}

/** Variant stock line: "3 left" when low, otherwise the plain state. */
export function variantStockLabel(v: { stock: number | null; state: StockState }) {
  if (v.state === "low" && v.stock !== null) return `${v.stock} left`;
  return STOCK_LABEL[v.state];
}

/** Metadata for an open shop page: canonical on the shop's own address. */
export function shopMetadata(m: { title: string; description: string; path: string; noindex?: boolean; image?: string }): Metadata {
  return pageMetadata({ ...m, path: shopUrl(m.path) });
}

/** Every shop page while the switch is off: quiet, and out of search results. */
export const CLOSED_METADATA: Metadata = {
  title: "Opening soon",
  description: "The shakilxvs shop is opening soon.",
  robots: { index: false, follow: false },
};

/** Long date for Drops, e.g. "22 December 2026". */
export function dropDate(iso: string | null) {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** "Drop 01". */
export function dropNumber(n: number) {
  return `Drop ${String(n).padStart(2, "0")}`;
}
