import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { variantLabel } from "@/modules/shop/cart";
import { adminCountOrders, adminCountProducts, adminShopSettings, lowStock, openOrderCount } from "@/modules/shop/admin";
import { toMajor } from "@/modules/shop/money";
import { dbShopEnabled } from "@/modules/shop/repo";
import { shopHomeHref } from "@/modules/shop/urls";
import { SettingsForm } from "./_components/settings-form";
import { ShopTabs } from "./_components/shop-tabs";
import { SwitchForm } from "./_components/switch-form";

export const metadata: Metadata = { title: "Shop" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/shop");
  const [enabled, { settings, zones }, open, products, orders, low] = await Promise.all([
    dbShopEnabled(db),
    adminShopSettings(db),
    openOrderCount(db),
    adminCountProducts(db),
    adminCountOrders(db),
    lowStock(db, 12),
  ]);
  const published = products.published ?? 0;
  const totalOrders = Object.values(orders).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHead title="Shop" lead="Your own goods, sold in Drops. Cash on delivery; digital files by email.">
        {enabled ? (
          <Link className="btn bs a-btn" href={shopHomeHref()} target="_blank" prefetch={false}>
            View the shop
          </Link>
        ) : null}
      </PageHead>
      <ShopTabs current="Overview" />

      <section className="a-card a-card-b" aria-label="Open or closed">
        <SwitchForm enabled={enabled} />
      </section>

      <div className="a-row2" style={{ marginTop: 16 }}>
        <section className="a-card" aria-labelledby="shop-now">
          <div className="a-card-h">
            <h2 id="shop-now">Right now</h2>
          </div>
          <ul className="a-list a-card-b" style={{ margin: 0, paddingLeft: 40, lineHeight: 1.9 }}>
            <li>
              <Link href="/admin/shop/orders?status=placed">{open}</Link> {open === 1 ? "order needs" : "orders need"} you (placed, confirmed or packed)
            </li>
            <li>
              <Link href="/admin/shop/orders">{totalOrders}</Link> orders in all
            </li>
            <li>
              <Link href="/admin/shop/products?status=published">{published}</Link> published {published === 1 ? "product" : "products"}
            </li>
          </ul>
        </section>
        <section className="a-card" aria-labelledby="shop-low">
          <div className="a-card-h">
            <h2 id="shop-low">Low stock</h2>
          </div>
          {low.length ? (
            <ul className="a-list a-card-b" style={{ margin: 0, paddingLeft: 40, lineHeight: 1.9 }}>
              {low.map((r, i) => (
                <li key={i}>
                  <Link href={`/admin/shop/products/${r.productId}`}>{r.name}</Link>
                  {variantLabel(r) ? ` (${variantLabel(r)})` : ""}: {r.stock === 0 ? <strong>sold out</strong> : `${r.stock} left`}
                </li>
              ))}
            </ul>
          ) : (
            <p className="a-hint a-card-b" style={{ margin: 0 }}>
              Nothing is running low.
            </p>
          )}
        </section>
      </div>

      <section className="a-card" aria-labelledby="shop-settings" style={{ marginTop: 16 }}>
        <div className="a-card-h">
          <h2 id="shop-settings">Settings</h2>
        </div>
        <SettingsForm
          v={{
            currency: settings?.currency ?? "BDT",
            lowStockAt: settings?.lowStockAt ?? 3,
            codNote: settings?.codNote ?? "",
            zones: zones.map((z) => ({ code: z.code, name: z.name, fee: toMajor(z.fee), eta: z.eta, active: z.active })),
          }}
        />
      </section>
    </>
  );
}
