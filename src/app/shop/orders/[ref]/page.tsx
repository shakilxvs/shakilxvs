import type { Metadata } from "next";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { downloadsFor } from "@/modules/shop/notify";
import { formatMoney } from "@/modules/shop/money";
import { orderWithDetails } from "@/modules/shop/orders";
import { getShopVisible } from "@/modules/shop/queries";
import type { OrderStatus } from "@/modules/shop/schema";
import { stepsFor } from "@/modules/shop/status";
import { verifyToken } from "@/modules/shop/tokens";
import { getStrings } from "@/modules/site/site-queries";
import { fmt, pick } from "@/modules/site/strings";
import { TRACK_KEYS } from "../../_components/labels";
import { OpeningSoon } from "../../_components/opening-soon";
import { ShopLink } from "../../_components/shop-link";
import s from "../../shop.module.css";
import { TrackForm } from "../track-form";
import { TrackHelp } from "../track-help";
import { ClearCart } from "./clear-cart";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getStrings();
  return { title: t["shop.order.meta_title"], robots: { index: false, follow: false } };
}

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
  const [details, L] = await Promise.all([ok ? orderWithDetails(getDb(), { ref: upper }) : null, getStrings()]);
  const label = (st: OrderStatus) => L[`shop.order.status.${st}`];
  const line = (st: OrderStatus) => L[`shop.order.line.${st}`];
  const price = (n: number, currency: string) => (n ? formatMoney(n, currency) : L["shop.free"]);

  if (!details) {
    if (!(await getShopVisible())) return <OpeningSoon />;
    return (
      <section className={`w ${s.page}`} aria-labelledby="tr-h">
        <div className={s.pageHead}>
          <h1 id="tr-h" className={s.title}>
            {L["shop.track.title"]}
          </h1>
          <p className="lead">{L["shop.track.lead"]}</p>
        </div>
        <div className={s.trackGrid}>
          <TrackForm defaultRef={/^SX-[0-9A-Z]{8}$/.test(upper) ? upper : ""} expired={Boolean(t)} labels={pick(L, [...TRACK_KEYS])} />
          <TrackHelp t={L} />
        </div>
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
  // Right after checkout: what happens now, in order.
  const next = isNew
    ? [
        ...(o.hasPhysical
          ? [L["shop.order.next_confirm"], L["shop.order.next_deliver"]]
          : [o.total === 0 || o.paymentStatus === "paid" ? L["shop.checkout.pay_free_text"] : L["shop.checkout.pay_later_text"]]),
        L["shop.order.next_track"],
      ]
    : [];

  return (
    <section className={`w ${s.page}`} aria-labelledby="order-h">
      {isNew ? <ClearCart /> : null}
      <div className={s.pageHead}>
        <p className={s.issueMeta}>
          <span>{fmt(L["shop.order.number"], { ref: o.ref })}</span>
          <span>{when(o.createdAt)}</span>
        </p>
        <h1 id="order-h" className={s.title}>
          {isNew ? fmt(L["shop.order.thanks"], { first }) : label(o.status)}
        </h1>
        <p className="lead">{isNew ? fmt(L["shop.order.sent_to"], { email: o.email, status: line(o.status) }) : line(o.status)}</p>
      </div>

      {stopped ? (
        <p className={s.notice}>{line(o.status)}</p>
      ) : (
        <ol className={s.progress} aria-label={L["shop.order.progress_aria"]}>
          {steps.map((st, i) => (
            <li key={st} data-done={i <= at || undefined} aria-current={i === at ? "step" : undefined}>
              <span className={s.dot} aria-hidden="true" />
              {label(st)}
            </li>
          ))}
        </ol>
      )}

      {next.length ? (
        <section className={s.next} aria-labelledby="next-h">
          <h2 id="next-h" className={s.subTitle}>
            {L["shop.order.next_title"]}
          </h2>
          <ol>
            {next.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ol>
        </section>
      ) : null}

      {downloads.length ? (
        <div className={s.downloads}>
          <h2 className={s.subTitle}>{L["shop.order.downloads"]}</h2>
          <ul>
            {downloads.map((d) => (
              <li key={d.id}>
                <a href={d.url} className="btn bs" rel="nofollow">
                  {fmt(L["shop.order.download"], { name: d.name })}
                </a>
                <span className={s.lineSub}>{fmt(L["shop.order.download_note"], { product: d.product })}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className={s.cartGrid}>
        <div className={s.stack}>
          <h2 className={s.subTitle}>{L["shop.order.items"]}</h2>
          <div className={s.panel}>
            <ul className={s.lines}>
              {items.map((i) => (
                <li key={i.id} className={s.line}>
                  <div className={s.lineInfo}>
                    <span className={s.lineName}>{i.productName}</span>
                    {i.variantLabel ? <span className={s.lineSub}>{i.variantLabel}</span> : null}
                    <span className={s.lineSub}>{fmt(L["shop.order.qty_price"], { qty: i.qty, price: price(i.unitPrice, o.currency) })}</span>
                  </div>
                  <span className={s.lineTotal}>{price(i.lineTotal, o.currency)}</span>
                </li>
              ))}
            </ul>
          </div>
          {publicEvents.length ? (
            <>
              <h2 className={s.subTitle}>{L["shop.order.history"]}</h2>
              <ol className={`${s.panel} ${s.history}`}>
                {publicEvents.map((e) => (
                  <li key={e.id}>
                    <time dateTime={e.createdAt.toISOString()}>{when(e.createdAt)}</time>
                    <span>{e.note || (e.status ? label(e.status) : "")}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </div>
        <aside className={s.summary} aria-label={L["shop.summary.aria"]}>
          <dl>
            <div>
              <dt>{L["shop.summary.subtotal"]}</dt>
              <dd>{formatMoney(o.subtotal, o.currency)}</dd>
            </div>
            {o.hasPhysical ? (
              <div>
                <dt>{o.zoneName ? fmt(L["shop.order.delivery_zone"], { zone: o.zoneName }) : L["shop.summary.delivery"]}</dt>
                <dd>{formatMoney(o.shippingFee, o.currency)}</dd>
              </div>
            ) : null}
            <div className={s.totalRow}>
              <dt>{L["shop.summary.total"]}</dt>
              <dd>{formatMoney(o.total, o.currency)}</dd>
            </div>
            <div>
              <dt>{L["shop.order.payment"]}</dt>
              <dd>
                {o.paymentStatus === "paid"
                  ? o.total
                    ? L["shop.order.paid"]
                    : L["shop.free"]
                  : o.hasPhysical
                    ? L["shop.order.cod"]
                    : L["shop.order.awaiting"]}
              </dd>
            </div>
          </dl>
          {o.address ? (
            <div className={s.addr}>
              <h2 className={s.lineSub}>{L["shop.order.delivering_to"]}</h2>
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
          <ShopLink href="/shop" className="btn bs">
            {L["shop.order.keep_browsing"]}
          </ShopLink>
        </aside>
      </div>
    </section>
  );
}
