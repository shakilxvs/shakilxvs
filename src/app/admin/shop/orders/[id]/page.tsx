import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, StatusPill, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { isUuid } from "@/modules/shop/admin";
import { formatMoney } from "@/modules/shop/money";
import { orderWithDetails } from "@/modules/shop/orders";
import { nextStatuses, STATUS_LABEL, stepsFor } from "@/modules/shop/status";
import { OrderActions } from "../../_components/order-actions";

export const metadata: Metadata = { title: "Order" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/shop/orders/${id}`);
  if (!isUuid(id)) notFound();
  const d = await orderWithDetails(db, { id });
  if (!d) notFound();
  const { order: o, items, events } = d;
  const next = nextStatuses(o.status, o);
  const steps = stepsFor(o);
  const at = steps.indexOf(o.status);
  const canPay = o.paymentStatus === "unpaid" && o.total > 0 && o.status !== "cancelled" && o.status !== "returned";

  return (
    <>
      <PageHead
        title={`Order ${o.ref}`}
        lead={
          <>
            Placed {fmtDate(o.createdAt, true)} · <StatusPill status={o.status} label={STATUS_LABEL[o.status]} />{" "}
            <StatusPill
              status={o.paymentStatus}
              label={o.paymentStatus === "paid" ? (o.total ? `Paid ${o.paidAt ? fmtDate(o.paidAt) : ""}`.trim() : "Free") : "Unpaid"}
            />
          </>
        }
      />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-labelledby="o-progress">
            <div className="a-card-h">
              <h2 id="o-progress">Progress</h2>
            </div>
            <div className="a-card-b" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <ol
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  margin: 0,
                  padding: 0,
                  listStyle: "none",
                }}
                aria-label="Order steps"
              >
                {steps.map((st, i) => (
                  <li key={st} aria-current={i === at ? "step" : undefined}>
                    <StatusPill status={i <= at && at >= 0 ? "published" : "archived"} label={`${i + 1}. ${STATUS_LABEL[st]}`} />
                  </li>
                ))}
              </ol>
              <OrderActions id={o.id} next={next} canPay={canPay} />
            </div>
          </section>

          <section className="a-card" aria-labelledby="o-items">
            <div className="a-card-h">
              <h2 id="o-items">Items</h2>
            </div>
            <div className="a-tbl-wrap">
              <table className="a-tbl">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>SKU</th>
                    <th>Qty</th>
                    <th>Price</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.id}>
                      <td>
                        {i.productName}
                        <span className="a-sub">
                          {[i.variantLabel, i.type === "digital" ? (i.grantedAt ? `Download sent ${fmtDate(i.grantedAt)}` : "Download not sent yet") : ""]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </td>
                      <td>{i.sku ?? ""}</td>
                      <td>{i.qty}</td>
                      <td>{formatMoney(i.unitPrice, o.currency)}</td>
                      <td>{formatMoney(i.lineTotal, o.currency)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4}>Subtotal</td>
                    <td>{formatMoney(o.subtotal, o.currency)}</td>
                  </tr>
                  {o.hasPhysical ? (
                    <tr>
                      <td colSpan={4}>Delivery{o.zoneName ? `, ${o.zoneName}` : ""}</td>
                      <td>{formatMoney(o.shippingFee, o.currency)}</td>
                    </tr>
                  ) : null}
                  <tr>
                    <th colSpan={4} scope="row" style={{ textAlign: "left" }}>
                      Total {o.paymentMethod === "cod" && o.paymentStatus === "unpaid" ? "(collect in cash)" : ""}
                    </th>
                    <th>{formatMoney(o.total, o.currency)}</th>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          <section className="a-card" aria-labelledby="o-history">
            <div className="a-card-h">
              <h2 id="o-history">History</h2>
            </div>
            <ol
              className="a-card-b"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 10,
                margin: 0,
                listStyle: "none",
              }}
            >
              {[...events].reverse().map((e) => (
                <li
                  key={e.id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "150px minmax(0,1fr)",
                    gap: 12,
                  }}
                >
                  <span className="a-hint">{fmtDate(e.createdAt, true)}</span>
                  <span>
                    {e.status ? <strong>{STATUS_LABEL[e.status]}. </strong> : null}
                    {e.note}
                    {e.internal ? <span className="a-hint"> (internal)</span> : e.kind === "note" ? <span className="a-hint"> (shown to buyer)</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="a-card a-side-panel" aria-labelledby="o-customer">
          <div className="a-card-h">
            <h2 id="o-customer">Customer</h2>
          </div>
          <div className="a-fields" style={{ gap: 10 }}>
            <p style={{ margin: 0 }}>
              <strong>{o.name}</strong>
              <br />
              <a href={`tel:${o.phone.replace(/[^\d+]/g, "")}`}>{o.phone}</a>
              <br />
              <a href={`mailto:${o.email}`}>{o.email}</a>
            </p>
            {o.address ? (
              <p style={{ margin: 0 }}>
                {o.address.line1}
                {o.address.area ? `, ${o.address.area}` : ""}
                <br />
                {o.address.city}
                {o.address.postcode ? ` ${o.address.postcode}` : ""}
                {o.zoneName ? (
                  <>
                    <br />
                    <span className="a-hint">{o.zoneName}</span>
                  </>
                ) : null}
              </p>
            ) : null}
            {o.note ? (
              <div>
                <span className="a-hint">Order note</span>
                <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{o.note}</p>
              </div>
            ) : null}
            <p className="a-hint" style={{ margin: 0 }}>
              Payment: {o.paymentMethod === "free" ? "free order" : o.hasPhysical ? "cash on delivery" : "arranged with the buyer"}
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
