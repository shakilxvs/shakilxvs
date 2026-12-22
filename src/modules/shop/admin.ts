import "server-only";
import { and, asc, count, desc, eq, ilike, isNotNull, lte, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/lib/db";
import type { ContentStatus } from "@/lib/db/schema";
import { DEFAULT_ZONES } from "./repo";
import { digitalAssets, drops, orders, productVariants, products, shippingZones, shopSettings, type OrderStatus } from "./schema";

/** Admin reads (all statuses). Public pages use ./queries. */

export const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function adminListProducts(db: Db, status?: ContentStatus) {
  const stock = sql<number | null>`(select sum(${productVariants.stock}) from ${productVariants} where ${productVariants.productId} = ${products.id} and not ${productVariants.archived})`;
  const variantsN = sql<number>`(select count(*) from ${productVariants} where ${productVariants.productId} = ${products.id} and not ${productVariants.archived})`;
  const q = db
    .select({ p: products, dropName: drops.name, stock, variants: variantsN })
    .from(products)
    .leftJoin(drops, eq(drops.id, products.dropId));
  return (status ? q.where(eq(products.status, status)) : q).orderBy(asc(products.sortOrder), asc(products.name));
}

export async function adminCountProducts(db: Db) {
  const rows = await db.select({ status: products.status, n: count() }).from(products).groupBy(products.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}

export async function adminGetProduct(db: Db, id: string) {
  if (!isUuid(id)) return null;
  const [p] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!p) return null;
  const [variants, files] = await Promise.all([
    db.select().from(productVariants).where(and(eq(productVariants.productId, id), eq(productVariants.archived, false))).orderBy(asc(productVariants.sortOrder)),
    db.select().from(digitalAssets).where(and(eq(digitalAssets.productId, id), eq(digitalAssets.archived, false))).orderBy(asc(digitalAssets.createdAt)),
  ]);
  return { ...p, variants, files };
}

export async function adminListDrops(db: Db, status?: ContentStatus) {
  const n = sql<number>`(select count(*) from ${products} where ${products.dropId} = ${drops.id} and ${products.status} <> 'archived')`;
  const q = db.select({ d: drops, products: n }).from(drops);
  return (status ? q.where(eq(drops.status, status)) : q).orderBy(asc(drops.sortOrder), asc(drops.number));
}

export async function adminCountDrops(db: Db) {
  const rows = await db.select({ status: drops.status, n: count() }).from(drops).groupBy(drops.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}

export async function adminGetDrop(db: Db, id: string) {
  if (!isUuid(id)) return null;
  const [d] = await db.select().from(drops).where(eq(drops.id, id)).limit(1);
  return d ?? null;
}

/** Drops for the product form's select (not archived). */
export async function adminDropOptions(db: Db) {
  return db
    .select({ id: drops.id, name: drops.name, number: drops.number })
    .from(drops)
    .where(sql`${drops.status} <> 'archived'`)
    .orderBy(asc(drops.sortOrder), asc(drops.number));
}

export async function adminListOrders(db: Db, opts: { status?: OrderStatus; q?: string; limit?: number } = {}) {
  const where: SQL[] = [];
  if (opts.status) where.push(eq(orders.status, opts.status));
  const q = opts.q?.trim().slice(0, 80);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push(or(ilike(orders.ref, like), ilike(orders.name, like), ilike(orders.email, like), ilike(orders.phone, like))!);
  }
  return db
    .select()
    .from(orders)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(orders.createdAt))
    .limit(opts.limit ?? 200);
}

export async function adminCountOrders(db: Db) {
  const rows = await db.select({ status: orders.status, n: count() }).from(orders).groupBy(orders.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}

/** Shop settings for the admin form, creating the row and default zones on first visit. */
export async function adminShopSettings(db: Db) {
  await db.insert(shopSettings).values({ id: 1 }).onConflictDoNothing();
  const existing = await db.select({ n: count() }).from(shippingZones);
  if (Number(existing[0]?.n ?? 0) === 0) await db.insert(shippingZones).values(DEFAULT_ZONES).onConflictDoNothing();
  const [[s], zones] = await Promise.all([
    db.select().from(shopSettings).where(eq(shopSettings.id, 1)).limit(1),
    db.select().from(shippingZones).orderBy(asc(shippingZones.sortOrder), asc(shippingZones.name)),
  ]);
  return { settings: s, zones };
}

/** Variants at or below the low-stock line (tracked stock only), for the dashboard alert. */
export async function lowStock(db: Db, limit = 8) {
  const [s] = await db.select({ at: shopSettings.lowStockAt }).from(shopSettings).where(eq(shopSettings.id, 1)).limit(1);
  const at = s?.at ?? 3;
  return db
    .select({
      productId: products.id,
      name: products.name,
      size: productVariants.size,
      colour: productVariants.colour,
      stock: productVariants.stock,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(
      and(
        eq(productVariants.archived, false),
        isNotNull(productVariants.stock),
        lte(productVariants.stock, at),
        eq(products.status, "published"),
        eq(products.type, "physical"),
      ),
    )
    .orderBy(asc(productVariants.stock), asc(products.name))
    .limit(limit);
}

/** Orders waiting on the owner (placed, or confirmed/packed and not shipped). */
export async function openOrderCount(db: Db) {
  const [r] = await db
    .select({ n: count() })
    .from(orders)
    .where(sql`${orders.status} in ('placed','confirmed','packed')`);
  return Number(r?.n ?? 0);
}
