import { z } from "zod";
import type { ImageRef } from "@/lib/db/schema/content";
import { t } from "@/modules/site/strings";
import type { ProductType } from "./schema";

/** Most of one variant per order, and most lines per cart (keeps abuse and mistakes small). */
export const MAX_QTY = 10;
export const MAX_LINES = 20;

/** What the browser keeps in localStorage. Prices are never trusted from the client. */
export const cartLineSchema = z.object({
  variantId: z.uuid(),
  qty: z.coerce.number().int().min(1).max(MAX_QTY),
});
export const cartSchema = z.array(cartLineSchema).max(MAX_LINES);
export type CartLine = z.infer<typeof cartLineSchema>;

/** A variant as the server sees it right now (from the database). */
export type SellableVariant = {
  variantId: string;
  productId: string;
  slug: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  type: ProductType;
  price: number;
  /** null = unlimited. */
  stock: number | null;
  /** Published, not archived, and (for samples) placeholders are on. */
  available: boolean;
  image: ImageRef | null;
};

export type PricedLine = {
  variantId: string;
  productId: string;
  slug: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  type: ProductType;
  unitPrice: number;
  qty: number;
  /** The most this line can hold: stock (when counted) within the per-line cap; 1 for a file. */
  maxQty: number;
  lineTotal: number;
  image: ImageRef | null;
};

export type CartIssue = { variantId: string; kind: "gone" | "sold_out" | "reduced"; message: string };

export type PricedCart = {
  lines: PricedLine[];
  issues: CartIssue[];
  subtotal: number;
  hasPhysical: boolean;
  hasDigital: boolean;
};

/**
 * Re-prices a cart against the current catalogue: unknown or unpublished variants drop out,
 * sold-out ones drop out, quantities above stock are cut down, duplicate lines merge, and
 * every price comes from the server. `issues` says what changed, for the cart page.
 */
export function priceCart(
  input: readonly CartLine[],
  catalogue: ReadonlyMap<string, SellableVariant>,
  /** Microcopy for the issue messages (Admin → Texts); defaults when omitted. */
  strings: Partial<Record<string, string>> = {},
): PricedCart {
  const merged = new Map<string, number>();
  for (const l of input.slice(0, MAX_LINES)) merged.set(l.variantId, Math.min(MAX_QTY, (merged.get(l.variantId) ?? 0) + l.qty));

  const lines: PricedLine[] = [];
  const issues: CartIssue[] = [];
  for (const [variantId, wanted] of merged) {
    const v = catalogue.get(variantId);
    if (!v || !v.available) {
      issues.push({ variantId, kind: "gone", message: t(strings, "shop.cart.issue.gone") });
      continue;
    }
    const name = v.variantLabel ? `${v.productName} (${v.variantLabel})` : v.productName;
    if (v.stock !== null && v.stock <= 0) {
      issues.push({ variantId, kind: "sold_out", message: t(strings, "shop.cart.issue.sold_out", { name }) });
      continue;
    }
    // A digital file is one per order: more copies would just be the same download.
    let qty = v.type === "digital" ? 1 : wanted;
    if (v.stock !== null && qty > v.stock) {
      qty = v.stock;
      issues.push({ variantId, kind: "reduced", message: t(strings, "shop.cart.issue.reduced", { stock: v.stock, name }) });
    }
    lines.push({
      variantId,
      productId: v.productId,
      slug: v.slug,
      productName: v.productName,
      variantLabel: v.variantLabel,
      sku: v.sku,
      type: v.type,
      unitPrice: v.price,
      qty,
      maxQty: v.type === "digital" ? 1 : Math.min(MAX_QTY, v.stock ?? MAX_QTY),
      lineTotal: v.price * qty,
      image: v.image,
    });
  }
  return {
    lines,
    issues,
    subtotal: lines.reduce((a, l) => a + l.lineTotal, 0),
    hasPhysical: lines.some((l) => l.type === "physical"),
    hasDigital: lines.some((l) => l.type === "digital"),
  };
}

/** Clothing sizes in wearing order; anything else keeps the order it was entered in. */
const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "XXXL", "3XL", "4XL", "5XL"];

/**
 * Sizes as a shopper reads them: S, M, L, XL (not the order they were added in), or numbers
 * low to high (shoe sizes). A mixed or unknown set keeps its entered order.
 */
export function sortSizes(sizes: readonly string[]): string[] {
  const rank = (z: string) => SIZE_ORDER.indexOf(z.trim().toUpperCase());
  if (sizes.every((z) => rank(z) >= 0)) return [...sizes].sort((a, b) => rank(a) - rank(b));
  const num = (z: string) => (/^\d+(\.\d+)?$/.test(z.trim()) ? Number(z) : NaN);
  if (sizes.every((z) => !Number.isNaN(num(z)))) return [...sizes].sort((a, b) => num(a) - num(b));
  return [...sizes];
}

/** "M / Black", "M", "Black" or "" from a variant's options. */
export function variantLabel(v: { size: string; colour: string }): string {
  return [v.size, v.colour].filter(Boolean).join(" / ");
}
