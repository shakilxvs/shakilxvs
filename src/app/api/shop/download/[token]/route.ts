import { and, eq } from "drizzle-orm";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { mediaConfig } from "@/modules/media/config";
import { privateDownloadUrl } from "@/modules/shop/files";
import { digitalAssets, orderItems, orders } from "@/modules/shop/schema";
import { verifyToken } from "@/modules/shop/tokens";
import { getStrings } from "@/modules/site/site-queries";

export const dynamic = "force-dynamic";

/** A plain-text answer; its words from Admin → Texts (Shop orders). */
async function page(status: number, key: "expired" | "not_found" | "unavailable" | "not_set_up") {
  const message = (await getStrings())[`shop.download.err.${key}`];
  return new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

/**
 * Download link from the "download ready" email or the order page. The token names the order
 * item and file and expires after 7 days. The item must still be granted and the order not
 * cancelled; then we redirect to a Cloudinary URL that works for 10 minutes.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/shop/download/[token]">) {
  const { token } = await ctx.params;
  const subject = verifyToken(env().authSecret, "download", decodeURIComponent(token));
  if (!subject) return page(410, "expired");
  const [itemId, assetId] = subject.split(":");
  if (!/^[0-9a-f-]{36}$/i.test(itemId ?? "") || !/^[0-9a-f-]{36}$/i.test(assetId ?? "")) return page(404, "not_found");

  const db = getDb();
  const [row] = await db
    .select({ item: orderItems, status: orders.status, asset: digitalAssets })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(digitalAssets, and(eq(digitalAssets.id, assetId), eq(digitalAssets.productId, orderItems.productId)))
    .where(eq(orderItems.id, itemId))
    .limit(1);
  if (!row || row.asset.archived) return page(404, "not_found");
  if (!row.item.grantedAt || row.status === "cancelled" || row.status === "returned") return page(403, "unavailable");

  const cfg = mediaConfig();
  if (!cfg.apiKey || !cfg.apiSecret) return page(503, "not_set_up");
  const url = privateDownloadUrl({
    cloud: cfg.cloud,
    apiKey: cfg.apiKey,
    apiSecret: cfg.apiSecret,
    publicId: row.asset.publicId,
    resourceType: row.asset.resourceType,
    format: row.asset.format,
  });
  return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
