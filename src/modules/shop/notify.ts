import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { env } from "@/env";
import { ownerAlertRecipients } from "@/modules/email/alert-recipient";
import type { Db } from "@/lib/db";
import { siteUrl } from "@/lib/site-url";
import { sendEmail } from "@/modules/email";
import { formatMoney } from "./money";
import type { OrderDetails } from "./orders";
import { digitalAssets, orderEvents, type OrderStatus } from "./schema";
import { STATUS_LABEL, STATUS_LINE } from "./status";
import { signToken } from "./tokens";
import { shopUrl } from "./urls";

/** Tracker links in emails work for 90 days; download links for 7. */
const TRACK_TTL = 90 * 24 * 3600 * 1000;
export const DOWNLOAD_TTL = 7 * 24 * 3600 * 1000;

export function trackUrl(ref: string, now = Date.now()) {
  const t = signToken(env().authSecret, "order", ref, now + TRACK_TTL);
  return `${shopUrl(`/orders/${ref}`)}?t=${encodeURIComponent(t)}`;
}

export function downloadUrl(itemId: string, assetId: string, now = Date.now()) {
  const t = signToken(env().authSecret, "download", `${itemId}:${assetId}`, now + DOWNLOAD_TTL);
  return `${siteUrl()}/api/shop/download/${encodeURIComponent(t)}`;
}

function log(event: string, ref: string, err?: unknown) {
  const e = err as { name?: string; status?: number } | undefined;
  console.error(JSON.stringify({ event, ref, error: e?.name ?? null, status: e?.status ?? null, at: new Date().toISOString() }));
}

async function recordEmail(db: Db, orderId: string, note: string) {
  await db.insert(orderEvents).values({ orderId, kind: "email", note, internal: true });
}

const label = (i: { productName: string; variantLabel: string }) => (i.variantLabel ? `${i.productName} (${i.variantLabel})` : i.productName);

/** Buyer confirmation, admin alerts, and (free digital orders) the download email. Never throws. */
export async function notifyOrderPlaced(db: Db, d: OrderDetails, granted: boolean) {
  const { order: o, items } = d;
  const money = (n: number) => formatMoney(n, o.currency);
  const payment = o.paymentMethod === "free" ? "Free" : "Cash on Delivery";
  try {
    await sendEmail({
      template: "shop-order-placed",
      to: o.email,
      props: {
        name: o.name.split(" ")[0] || o.name,
        orderRef: o.ref,
        items: items.map((i) => ({ name: label(i), qty: i.qty, total: money(i.lineTotal) })),
        subtotal: money(o.subtotal),
        shipping: o.hasPhysical ? money(o.shippingFee) : undefined,
        total: money(o.total),
        payment,
        delivery: o.zoneName ?? undefined,
        trackUrl: trackUrl(o.ref),
        downloadsFollow: granted,
      },
    });
    await recordEmail(db, o.id, "Emailed the order confirmation.");
  } catch (err) {
    log("shop.email_failed", o.ref, err);
  }
  for (const to of (await ownerAlertRecipients())) {
    try {
      await sendEmail({
        template: "shop-order-alert",
        to,
        replyTo: o.email,
        props: {
          orderRef: o.ref,
          name: o.name,
          phone: o.phone,
          total: money(o.total),
          payment,
          items: items.map((i) => `${label(i)}${i.qty > 1 ? ` × ${i.qty}` : ""}`),
          area: o.zoneName ?? undefined,
          note: o.note || undefined,
          adminUrl: `${siteUrl()}/admin/shop/orders/${o.id}`,
        },
      });
    } catch (err) {
      log("shop.alert_failed", o.ref, err);
    }
  }
  if (granted) await notifyDownloads(db, d, items.filter((i) => i.type === "digital").map((i) => i.id));
}

/** Status change (or payment) email to the buyer. Never throws. */
export async function notifyStatus(db: Db, d: OrderDetails, status: OrderStatus | "paid") {
  const { order: o } = d;
  const isPaid = status === "paid";
  try {
    await sendEmail({
      template: "shop-order-status",
      to: o.email,
      props: {
        name: o.name.split(" ")[0] || o.name,
        orderRef: o.ref,
        status: isPaid ? "Payment received" : STATUS_LABEL[status],
        line: isPaid ? `We received ${formatMoney(o.total, o.currency)}. Thank you.` : STATUS_LINE[status],
        trackUrl: trackUrl(o.ref),
      },
    });
    await recordEmail(db, o.id, `Emailed: ${isPaid ? "payment received" : STATUS_LABEL[status].toLowerCase()}.`);
  } catch (err) {
    log("shop.email_failed", o.ref, err);
  }
}

/** Download links for granted digital items (one link per file). Never throws. */
export async function notifyDownloads(db: Db, d: OrderDetails, itemIds: string[]) {
  const { order: o, items } = d;
  const granted = items.filter((i) => itemIds.includes(i.id) && i.type === "digital" && i.productId);
  if (!granted.length) return;
  try {
    const assets = await db
      .select()
      .from(digitalAssets)
      .where(and(inArray(digitalAssets.productId, granted.map((i) => i.productId!)), eq(digitalAssets.archived, false)));
    const files = granted.flatMap((i) => assets.filter((a) => a.productId === i.productId).map((a) => ({ name: a.filename, url: downloadUrl(i.id, a.id) })));
    if (!files.length) {
      await db.insert(orderEvents).values({ orderId: o.id, kind: "note", note: "No file is attached to this product yet, so no download email was sent.", internal: true });
      return;
    }
    await sendEmail({
      template: "shop-download-ready",
      to: o.email,
      props: { name: o.name.split(" ")[0] || o.name, orderRef: o.ref, files, expiresIn: "7 days", trackUrl: trackUrl(o.ref) },
      // A resend from the tracker must go out again, so the key includes the time.
      idempotencyKey: `shop-download:${o.id}:${itemIds.sort().join(",")}:${Math.floor(Date.now() / 60000)}`,
    });
    await recordEmail(db, o.id, "Emailed the download links.");
  } catch (err) {
    log("shop.email_failed", o.ref, err);
  }
}

/** Download links for an order's granted items, for the tracker page (fresh 7-day links each view). */
export async function downloadsFor(db: Db, d: OrderDetails) {
  const granted = d.items.filter((i) => i.type === "digital" && i.grantedAt && i.productId);
  if (!granted.length || d.order.status === "cancelled" || d.order.status === "returned") return [];
  const assets = await db
    .select()
    .from(digitalAssets)
    .where(and(inArray(digitalAssets.productId, granted.map((i) => i.productId!)), eq(digitalAssets.archived, false)));
  return granted.flatMap((i) =>
    assets.filter((a) => a.productId === i.productId).map((a) => ({ id: `${i.id}:${a.id}`, product: i.productName, name: a.filename, url: downloadUrl(i.id, a.id) })),
  );
}
