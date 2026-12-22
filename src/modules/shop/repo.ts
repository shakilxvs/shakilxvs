import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { siteSettings } from "@/lib/db/schema/content";
import type { ImageRef } from "@/lib/db/schema/content";
import type { SeoFields } from "@/lib/db/schema/site";
import { variantLabel, type SellableVariant } from "./cart";
import { drops, productVariants, products, shippingZones, shopSettings, type Pricing, type ProductType } from "./schema";

/** Database reads behind the public shop. Pages go through ./queries (cached, shop-off aware). */

export type ShopConfig = {
  currency: string;
  lowStockAt: number;
  codNote: string;
  zones: { code: string; name: string; fee: number; eta: string }[];
};

export const DEFAULT_CONFIG: ShopConfig = { currency: "BDT", lowStockAt: 3, codNote: "", zones: [] };

/** Default flat rates, created on first use and editable in /admin/shop (owner to confirm). */
export const DEFAULT_ZONES = [
  { code: "dhaka", name: "Inside Dhaka", fee: 7000, eta: "1–2 days", sortOrder: 1 },
  { code: "outside", name: "Outside Dhaka", fee: 13000, eta: "3–5 days", sortOrder: 2 },
];

export async function dbShopEnabled(db: Db): Promise<boolean> {
  const [row] = await db.select({ on: siteSettings.shopEnabled }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  return row?.on ?? false;
}

/**
 * True when at least one published product would be listed: real ones always, labelled
 * samples only while "Show sample content" is on (never on Vercel production).
 */
export async function dbHasListedProducts(db: Db, opts: { includeSamples: boolean }): Promise<boolean> {
  const published = eq(products.status, "published");
  const [row] = await db
    .select({ id: products.id })
    .from(products)
    .where(opts.includeSamples ? published : and(published, eq(products.sample, false)))
    .limit(1);
  return Boolean(row);
}

export async function dbShopConfig(db: Db): Promise<ShopConfig> {
  const [[s], zones] = await Promise.all([
    db.select().from(shopSettings).where(eq(shopSettings.id, 1)).limit(1),
    db
      .select({ code: shippingZones.code, name: shippingZones.name, fee: shippingZones.fee, eta: shippingZones.eta })
      .from(shippingZones)
      .where(eq(shippingZones.active, true))
      .orderBy(asc(shippingZones.sortOrder), asc(shippingZones.name)),
  ]);
  return { currency: s?.currency ?? "BDT", lowStockAt: s?.lowStockAt ?? 3, codNote: s?.codNote ?? "", zones };
}

export type StockState = "unlimited" | "in" | "low" | "out";

export type ShopVariant = { id: string; size: string; colour: string; label: string; stock: number | null; state: StockState };

export type ShopProduct = {
  id: string;
  slug: string;
  name: string;
  type: ProductType;
  pricing: Pricing;
  price: number;
  compareAt: number | null;
  summary: string;
  description: string;
  media: ImageRef[];
  sample: boolean;
  drop: { slug: string; name: string; number: number } | null;
  variants: ShopVariant[];
  /** Best state across variants (in > low > out). */
  state: StockState;
  /** Own search fields (admin); empty = name and summary. */
  seo?: SeoFields | null;
};

export type ShopDrop = {
  id: string;
  slug: string;
  name: string;
  number: number;
  releasedOn: string | null;
  story: string;
  sample: boolean;
};

export function stockState(stock: number | null, lowAt: number): StockState {
  if (stock === null) return "unlimited";
  if (stock <= 0) return "out";
  return stock <= lowAt ? "low" : "in";
}

const RANK: Record<StockState, number> = { unlimited: 3, in: 2, low: 1, out: 0 };

/** Published products with their drop and live variants, in shop order. */
export async function dbListProducts(db: Db, opts: { includeSamples: boolean; lowAt?: number }): Promise<ShopProduct[]> {
  const rows = await db
    .select({ p: products, d: { slug: drops.slug, name: drops.name, number: drops.number, status: drops.status } })
    .from(products)
    .leftJoin(drops, eq(drops.id, products.dropId))
    .where(eq(products.status, "published"))
    .orderBy(asc(products.sortOrder), asc(products.name));
  const visible = rows.filter((r) => opts.includeSamples || !r.p.sample);
  if (!visible.length) return [];
  const variants = await db
    .select()
    .from(productVariants)
    .where(and(inArray(productVariants.productId, visible.map((r) => r.p.id)), eq(productVariants.archived, false)))
    .orderBy(asc(productVariants.sortOrder));
  const lowAt = opts.lowAt ?? 3;
  return visible.map(({ p, d }) => {
    const vs: ShopVariant[] = variants
      .filter((v) => v.productId === p.id)
      .map((v) => ({ id: v.id, size: v.size, colour: v.colour, label: variantLabel(v), stock: v.stock, state: stockState(v.stock, lowAt) }));
    const state = vs.reduce<StockState>((best, v) => (RANK[v.state] > RANK[best] ? v.state : best), "out");
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      type: p.type,
      pricing: p.pricing,
      price: p.price,
      compareAt: p.compareAt,
      summary: p.summary,
      description: p.description,
      media: p.media ?? [],
      sample: p.sample,
      drop: d && d.status === "published" ? { slug: d.slug, name: d.name, number: d.number } : null,
      variants: vs,
      state,
      seo: p.seo ?? null,
    };
  });
}

export async function dbListDrops(db: Db, opts: { includeSamples: boolean }): Promise<ShopDrop[]> {
  const rows = await db.select().from(drops).where(eq(drops.status, "published")).orderBy(asc(drops.sortOrder), asc(drops.number));
  return rows
    .filter((d) => opts.includeSamples || !d.sample)
    .map((d) => ({ id: d.id, slug: d.slug, name: d.name, number: d.number, releasedOn: d.releasedOn, story: d.story, sample: d.sample }));
}

/** Current price and stock for the variants in a cart. Archived or unpublished ones are unavailable. */
export async function dbCatalogueFor(db: Db, variantIds: string[], opts: { includeSamples: boolean }): Promise<Map<string, SellableVariant>> {
  const map = new Map<string, SellableVariant>();
  if (!variantIds.length) return map;
  const rows = await db
    .select({ v: productVariants, p: products })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(inArray(productVariants.id, variantIds));
  for (const { v, p } of rows) {
    map.set(v.id, {
      variantId: v.id,
      productId: p.id,
      slug: p.slug,
      productName: p.name,
      variantLabel: variantLabel(v),
      sku: v.sku,
      type: p.type,
      price: p.pricing === "free" ? 0 : p.price,
      stock: p.type === "digital" ? null : v.stock,
      available: !v.archived && p.status === "published" && (opts.includeSamples || !p.sample),
      image: p.media?.[0] ?? null,
    });
  }
  return map;
}
