import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { t } from "@/modules/site/strings";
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

/**
 * Public pages pass the site's microcopy (Admin → Texts) as `strings`; without it (admin,
 * tests) these return the built-in words above.
 */
type Copy = Partial<Record<string, string>>;

/** A stock state in public words. */
export function stockLabel(state: StockState, strings: Copy = {}) {
  return t(strings, `shop.stock.${state}`);
}

/** A product type in public words (the type filter). */
export function typeLabel(type: keyof typeof TYPE_LABEL, strings: Copy = {}) {
  return t(strings, `shop.type.${type}`);
}

/** "Free" for free products, otherwise the formatted price. */
export function priceLabel(p: { pricing: "free" | "paid"; price: number }, currency: string, strings: Copy = {}) {
  return p.pricing === "free" || p.price === 0 ? t(strings, "shop.free") : formatMoney(p.price, currency);
}

/** Metadata for an open shop page: canonical on the shop's own address. */
export function shopMetadata(m: { title: string; description: string; path: string; noindex?: boolean; image?: string }): Metadata {
  return pageMetadata({ ...m, path: shopUrl(m.path) });
}

/** Every shop page while the switch is off: quiet, and out of search results. */
export function closedMetadata(strings: Copy = {}): Metadata {
  return {
    title: t(strings, "shop.meta.closed_title"),
    description: t(strings, "shop.meta.closed_description"),
    robots: { index: false, follow: false },
  };
}

export const CLOSED_METADATA: Metadata = closedMetadata();

/** Long date for Drops, e.g. "22 December 2026". */
export function dropDate(iso: string | null) {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** "Drop 01". */
export function dropNumber(n: number, strings: Copy = {}) {
  return t(strings, "shop.drop_number", { n: String(n).padStart(2, "0") });
}
