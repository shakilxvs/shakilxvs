import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHead, StatusFilter, StatusPill, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminCountOrders, adminListOrders } from "@/modules/shop/admin";
import { formatMoney } from "@/modules/shop/money";
import { ORDER_STATUSES, type OrderStatus } from "@/modules/shop/schema";
import { STATUS_LABEL } from "@/modules/shop/status";
import { ShopTabs } from "../_components/shop-tabs";

export const metadata: Metadata = { title: "Orders" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/shop/orders");
  const sp = await searchParams;
  const status = ORDER_STATUSES.includes(sp.status as OrderStatus) ? (sp.status as OrderStatus) : undefined;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const [rows, counts] = await Promise.all([adminListOrders(db, { status, q }), adminCountOrders(db)]);
  const csv = `/api/admin/shop/orders.csv${status || q ? `?${new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}) })}` : ""}`;

  return (
    <>
      <PageHead title="Orders" lead="Newest first. Open an order to confirm, pack, ship or mark it paid.">
        <a className="btn bs a-btn" href={csv} download>
          Export CSV
        </a>
      </PageHead>
      <ShopTabs current="Orders" />
      <div className="a-filters" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <StatusFilter base="/admin/shop/orders" current={status ?? "all"} options={ORDER_STATUSES} counts={counts} />
        <form method="get" action="/admin/shop/orders" role="search" style={{ display: "flex", gap: 8, flex: "1 1 280px", minWidth: 0, maxWidth: 480 }}>
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <label className="sr-only" htmlFor="order-q">
            Search orders
          </label>
          <input id="order-q" className="input" type="search" name="q" defaultValue={q} placeholder="Order number, name, email or phone" style={{ flex: 1, minWidth: 0 }} />
          <button type="submit" className="btn bs a-btn">
            Search
          </button>
        </form>
      </div>
      <section className="a-card" aria-label="Orders">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Placed</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Link href={`/admin/shop/orders/${o.id}`}>{o.ref}</Link>
                      <span className="a-sub">{o.hasPhysical ? (o.hasDigital ? "Goods + digital" : "Goods") : "Digital"}</span>
                    </td>
                    <td>
                      {o.name}
                      <span className="a-sub">{o.phone}</span>
                    </td>
                    <td>{formatMoney(o.total, o.currency)}</td>
                    <td>
                      <StatusPill status={o.paymentStatus} />
                    </td>
                    <td>
                      <StatusPill status={o.status} label={STATUS_LABEL[o.status]} />
                    </td>
                    <td className="a-when">{fmtDate(o.createdAt, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={q ? "search" : status ? "filter" : "bag"}>
            {q || status ? "No orders match." : "No orders yet. They appear here as soon as someone checks out."}
          </EmptyState>
        )}
      </section>
    </>
  );
}
