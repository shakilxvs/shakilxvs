import { requireAdmin } from "@/modules/admin/context";
import { auditAdmin } from "@/modules/admin/write";
import { adminListOrders } from "@/modules/shop/admin";
import { toMajor } from "@/modules/shop/money";
import { ORDER_STATUSES, type OrderStatus } from "@/modules/shop/schema";

export const dynamic = "force-dynamic";

/** One CSV cell: quoted, and never read as a formula by a spreadsheet. */
function cell(v: string | number | null | undefined): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Orders as CSV (same filters as the list). Admin only; each export is audited. */
export async function GET(req: Request) {
  const ctx = await requireAdmin("/admin/shop/orders");
  const sp = new URL(req.url).searchParams;
  const status = ORDER_STATUSES.includes(sp.get("status") as OrderStatus) ? (sp.get("status") as OrderStatus) : undefined;
  const q = sp.get("q")?.slice(0, 80) ?? "";
  const rows = await adminListOrders(ctx.db, { status, q, limit: 5000 });
  const head = ["Order", "Placed", "Status", "Payment", "Paid at", "Name", "Phone", "Email", "Address", "City", "Area", "Postcode", "Zone", "Currency", "Subtotal", "Delivery", "Total", "Note"];
  const lines = rows.map((o) =>
    [
      o.ref,
      o.createdAt.toISOString(),
      o.status,
      o.paymentStatus,
      o.paidAt?.toISOString() ?? "",
      o.name,
      o.phone,
      o.email,
      o.address?.line1 ?? "",
      o.address?.city ?? "",
      o.address?.area ?? "",
      o.address?.postcode ?? "",
      o.zoneName ?? "",
      o.currency,
      toMajor(o.subtotal),
      toMajor(o.shippingFee),
      toMajor(o.total),
      o.note,
    ]
      .map(cell)
      .join(","),
  );
  await auditAdmin(ctx, "order.export", "order", "-", { rows: rows.length, status: status ?? "all", q });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(`\uFEFF${[head.map(cell).join(","), ...lines].join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="shop-orders-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
