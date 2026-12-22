import type { Metadata } from "next";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { downloadsFor } from "@/modules/shop/notify";
import { formatMoney } from "@/modules/shop/money";
import { orderWithDetails } from "@/modules/shop/orders";
import { getShopEnabled } from "@/modules/shop/queries";
import { STATUS_LABEL, STATUS_LINE, stepsFor } from "@/modules/shop/status";
import { verifyToken } from "@/modules/shop/tokens";
import { OpeningSoon } from "../../_components/opening-soon";
import { ShopLink } from "../../_components/shop-link";
import s from "../../shop.module.css";
import { TrackForm } from "../track-form";
import { ClearCart } from "./clear-cart";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

const when = (d: Date) =>
  d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" });

/**
 * The order tracker. A signed `t` (from checkout, the lookup form or an email) opens the
 * order; anything else gets the lookup form. Works even after the shop is switched off,
 * so customers can always follow an order they placed.
 */
export default async function OrderPage({ params, searchParams }: PageProps<"/shop/orders/[ref]">) {
  const { ref } = await params;
  const q = await searchParams;
  const t = typeof q.t === "string" ? q.t : "";
  const isNew = q.new === "1";
  const upper = ref.toUpperCase();
  const ok = t && contentFromDb() ? verifyToken(env().authSecret, "order", t) === upper : false;
  const details = ok ? await orderWithDetails(getDb(), { ref: upper }) : null;

  if (!details) {
    if (!(await getShopEnabled())) return <OpeningSoon />;
    return (
      <section className={`w ${s.page} ${s.narrow}`} aria-labelledby="tr-h">
        <h1 id="tr-h" className={s.title}>
          Track an order
        </h1>
        <TrackForm defaultRef={/^SX-[0-9A-Z]{8}$/.test(upper) ? upper : ""} expired={Boolean(t)} />
      </section>
    );
  }

  const { order: o, items, events } = details;
  const downloads = await downloadsFor(getDb(), details);
  const steps = stepsFor(o);
  const at = steps.indexOf(o.status);
  const stopped = o.status === "cancelled" || o.status === "returned";
  const publicEvents = events.filter((e) => !e.internal);
  const first = o.name.split(" ")[0] || o.name;

  return (
    <section className={`w ${s.page}`} aria-labelledby="order-h">
      {isNew ? <ClearCart /> : null}
      <p className={s.issueMeta}>
        <span>Order {o.ref}</span>
        <span>{when(o.createdAt)}</span>
      </p>
      <h1 id="order-h" className={s.title}>
        {isNew ? `Thanks, ${first}. Your order is in.` : STATUS_LABEL[o.status]}
      </h1>
      <p className="lead">
        {isNew ? `We sent a confirmation to ${o.email}. ${STATUS_LINE[o.status]}` : STATUS_LINE[o.status]}
      </p>

      {stopped ? (
        <p className={s.notice}>{STATUS_LINE[o.status]}</p>
      ) : (
        <ol className={s.progress} aria-label="Order progress">
          {steps.map((st, i) => (
            <li key={st} data-done={i <= at || undefined} aria-current={i === at ? "step" : undefined}>
              <span className={s.dot} aria-hidden="true" />
              {STATUS_LABEL[st]}
            </li>
          ))}
        </ol>
      )}

      {downloads.length ? (
        <div className={s.downloads}>
          <h2 className={s.subTitle}>Your downloads</h2>
          <ul>
            {downloads.map((d) => (
              <li key={d.id}>
                <a href={d.url} className="btn bs" rel="nofollow">
                  Download {d.name}
                </a>
                <span className={s.lineSub}>{d.product}. The link works for 7 days.</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className={s.cartGrid}>
        <div>
          <h2 className={s.subTitle}>Items</h2>
          <ul className={s.lines}>
            {items.map((i) => (
              <li key={i.id} className={s.line}>
                <div className={s.lineInfo}>
                  <span className={s.lineName}>{i.productName}</span>
                  {i.variantLabel ? <span className={s.lineSub}>{i.variantLabel}</span> : null}
                  <span className={s.lineSub}>
                    {i.qty} × {i.unitPrice ? formatMoney(i.unitPrice, o.currency) : "Free"}
                  </span>
                </div>
                <span className={s.lineTotal}>{i.lineTotal ? formatMoney(i.lineTotal, o.currency) : "Free"}</span>
              </li>
            ))}
          </ul>
          {publicEvents.length ? (
            <>
              <h2 className={s.subTitle}>History</h2>
              <ol className={s.history}>
                {publicEvents.map((e) => (
                  <li key={e.id}>
                    <time dateTime={e.createdAt.toISOString()}>{when(e.createdAt)}</time>
                    <span>{e.note || (e.status ? STATUS_LABEL[e.status] : "")}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </div>
        <aside className={s.summary} aria-label="Order summary">
          <dl>
            <div>
              <dt>Subtotal</dt>
              <dd>{formatMoney(o.subtotal, o.currency)}</dd>
            </div>
            {o.hasPhysical ? (
              <div>
                <dt>Delivery{o.zoneName ? `, ${o.zoneName}` : ""}</dt>
                <dd>{formatMoney(o.shippingFee, o.currency)}</dd>
              </div>
            ) : null}
            <div className={s.totalRow}>
              <dt>Total</dt>
              <dd>{formatMoney(o.total, o.currency)}</dd>
            </div>
            <div>
              <dt>Payment</dt>
              <dd>{o.paymentStatus === "paid" ? (o.total ? "Paid" : "Free") : o.hasPhysical ? "Cash on delivery" : "Awaiting payment"}</dd>
            </div>
          </dl>
          {o.address ? (
            <div className={s.addr}>
              <h2 className={s.lineSub}>Delivering to</h2>
              <p>
                {o.name}
                <br />
                {o.address.line1}
                {o.address.area ? `, ${o.address.area}` : ""}
                <br />
                {o.address.city}
                {o.address.postcode ? ` ${o.address.postcode}` : ""}
              </p>
            </div>
          ) : null}
          <ShopLink href="/shop" className="btn bs" style={{ width: "100%" }}>
            Keep browsing
          </ShopLink>
        </aside>
      </div>
    </section>
  );
}
