import "server-only";
import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { getShowSamples } from "@/modules/settings";
import { DEFAULT_CONFIG, dbHasListedProducts, dbListDrops, dbListProducts, dbShopConfig, dbShopEnabled, type ShopConfig, type ShopDrop, type ShopProduct } from "./repo";

/**
 * Public shop reads. All cached under the shop/settings tags and refreshed on admin writes.
 * Without a database (seed content) the shop is always off: there is nothing to sell.
 */

/** The admin on/off switch (site_settings.shop_enabled). Off on any read error. */
export function getShopEnabled(): Promise<boolean> {
  return readContent({ tag: CONTENT_TAGS.settings, key: ["shop-enabled"], db: dbShopEnabled, seed: () => false });
}

/**
 * Whether the shop is shown to the public: switched on AND at least one published product to
 * list. Labelled samples count only while "Show sample content" is on; pass
 * `includeSamples: false` where samples are never listed (sitemap, llms.txt, assistant index),
 * so crawlers never meet a shop with nothing real in it. The footer link, the shop pages and
 * checkout use the default. Admin (/admin/shop) is unaffected.
 * Cached under the settings tag (switch, samples) and the shop tag (products); the shop admin
 * actions revalidate both.
 */
export async function getShopVisible(opts: { includeSamples?: boolean } = {}): Promise<boolean> {
  if (!(await getShopEnabled())) return false;
  const includeSamples = opts.includeSamples ?? (await getShowSamples());
  return readContent({
    tag: CONTENT_TAGS.shop,
    key: ["has-listed-products", includeSamples ? "with-samples" : "real"],
    db: (db) => dbHasListedProducts(db, { includeSamples }),
    seed: () => false,
  });
}

export function getShopConfig(): Promise<ShopConfig> {
  return readContent({ tag: CONTENT_TAGS.shop, key: ["config"], db: dbShopConfig, seed: () => DEFAULT_CONFIG });
}

export async function listShopProducts(): Promise<ShopProduct[]> {
  if (!(await getShopEnabled())) return [];
  const [includeSamples, config] = await Promise.all([getShowSamples(), getShopConfig()]);
  return readContent({
    tag: CONTENT_TAGS.shop,
    key: ["products", includeSamples ? "with-samples" : "real", String(config.lowStockAt)],
    db: (db) => dbListProducts(db, { includeSamples, lowAt: config.lowStockAt }),
    seed: () => [],
  });
}

export async function getShopProduct(slug: string): Promise<ShopProduct | null> {
  return (await listShopProducts()).find((p) => p.slug === slug) ?? null;
}

export async function listShopDrops(): Promise<ShopDrop[]> {
  if (!(await getShopEnabled())) return [];
  const includeSamples = await getShowSamples();
  return readContent({
    tag: CONTENT_TAGS.shop,
    key: ["drops", includeSamples ? "with-samples" : "real"],
    db: (db) => dbListDrops(db, { includeSamples }),
    seed: () => [],
  });
}

export async function getShopDrop(slug: string): Promise<ShopDrop | null> {
  return (await listShopDrops()).find((d) => d.slug === slug) ?? null;
}
