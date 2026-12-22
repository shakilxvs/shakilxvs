import type { Metadata } from "next";
import Link from "next/link";
import { Reorder } from "@/components/admin/reorder";
import { DeletedNote, EmptyState, ListSearch, PageHead, StatusFilter, fmtDate } from "@/components/admin/ui";
import { AllCheck, BulkList, RowCheck } from "@/components/admin/records";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { matchesQuery } from "@/modules/admin/records";
import { getSampleSwitches } from "@/modules/samples/live";
import { LiveStatusPill, ReplaceSampleLink, SampleTag } from "@/components/admin/samples";
import { adminCountProducts, adminListProducts, adminShopSettings } from "@/modules/shop/admin";
import { moveProduct } from "@/modules/shop/admin-actions";
import { formatMoney } from "@/modules/shop/money";
import { ShopTabs } from "../_components/shop-tabs";

export const metadata: Metadata = { title: "Products" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/shop/products");
  const sp = await searchParams;
  const status = CONTENT_STATUSES.includes(sp.status as ContentStatus) ? (sp.status as ContentStatus) : undefined;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [allRows, counts, { settings }, { showSamples }] = await Promise.all([
    adminListProducts(db, status),
    adminCountProducts(db),
    adminShopSettings(db),
    getSampleSwitches(db),
  ]);
  const rows = allRows.filter((r) => matchesQuery(q, r.p.name, r.p.slug, r.p.summary, r.dropName));
  const currency = settings?.currency ?? "BDT";
  return (
    <>
      <PageHead title="Products" lead="Everything the shop sells, in grid order. Publishing puts a product in the shop.">
        <Link className="btn bp a-btn" href="/admin/shop/products/new">
          New product
        </Link>
      </PageHead>
      <ShopTabs current="Products" />
      <div className="a-filters">
        <StatusFilter base="/admin/shop/products" current={status ?? "all"} options={CONTENT_STATUSES} counts={counts} />
        <ListSearch base="/admin/shop/products" q={q} status={status} label="Search products" placeholder="Name or slug" />
      </div>
      <DeletedNote show={sp.deleted === "1"} />
      <BulkList kind="product" noun="product" nouns="products" />
      <section className="a-card" aria-label="Products">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-check-col">
                    <AllCheck kind="product" />
                  </th>
                  <th className="a-num-col">Order</th>
                  <th>Product</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ p, dropName, stock, variants }, i) => (
                  <tr key={p.id}>
                    <td className="a-check-col">
                      <RowCheck kind="product" id={p.id} label={p.name || p.slug} />
                    </td>
                    <td className="a-num-col">
                      {status || q ? p.sortOrder : <Reorder label={p.name} first={i === 0} last={i === rows.length - 1} move={moveProduct.bind(null, p.id)} />}
                    </td>
                    <td>
                      <Link href={`/admin/shop/products/${p.id}`}>{p.name}</Link>
                      {p.sample ? (
                        <>
                          <SampleTag />
                          <ReplaceSampleLink href={`/admin/shop/products/${p.id}`} />
                        </>
                      ) : null}
                      <span className="a-sub">
                        {p.type === "digital" ? "Digital" : "Goods"}
                        {dropName ? ` · ${dropName}` : ""}
                      </span>
                    </td>
                    <td>{p.pricing === "free" ? "Free" : formatMoney(p.price, currency)}</td>
                    <td>
                      {p.type === "digital" ? "Unlimited" : stock === null ? "Not tracked" : `${stock}`}
                      {p.type === "physical" ? <span className="a-sub">{variants} {Number(variants) === 1 ? "kind" : "kinds"}</span> : null}
                    </td>
                    <td>
                      <LiveStatusPill status={p.status} sample={p.sample} showSamples={showSamples} />
                    </td>
                    <td className="a-date">{fmtDate(p.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/shop/products/new" cta="New product">
            {q ? `Nothing matches “${q}”.` : <>No products{status ? ` with status “${status}”` : ""} yet.</>}
          </EmptyState>
        )}
      </section>
    </>
  );
}
