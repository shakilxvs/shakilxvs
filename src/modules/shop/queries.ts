import "server-only";
import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { getShowPlaceholders } from "@/modules/settings";
import { DEFAULT_CONFIG, dbListDrops, dbListProducts, dbShopConfig, dbShopEnabled, type ShopConfig, type ShopDrop, type ShopProduct } from "./repo";

/**
 * Public shop reads. All cached under the shop/settings tags and refreshed on admin writes.
 * Without a database (seed content) the shop is always off: there is nothing to sell.
 */

/** The admin on/off switch (site_settings.shop_enabled). Off on any read error. */
export function getShopEnabled(): Promise<boolean> {
  return readContent({ tag: CONTENT_TAGS.settings, key: ["shop-enabled"], db: dbShopEnabled, seed: () => false });
}

export function getShopConfig(): Promise<ShopConfig> {
  return readContent({ tag: CONTENT_TAGS.shop, key: ["config"], db: dbShopConfig, seed: () => DEFAULT_CONFIG });
}

export async function listShopProducts(): Promise<ShopProduct[]> {
  if (!(await getShopEnabled())) return [];
  const [includeSamples, config] = await Promise.all([getShowPlaceholders(), getShopConfig()]);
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
  const includeSamples = await getShowPlaceholders();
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
