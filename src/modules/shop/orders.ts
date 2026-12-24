import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { upsertContact } from "@/modules/contacts/store";
import { isUniqueViolation } from "@/modules/admin/state";
import { t } from "@/modules/site/strings";
import { priceCart, type CartIssue, type CartLine, type PricedCart } from "./cart";
import { dbCatalogueFor, type ShopConfig } from "./repo";
import { orderEvents, orderItems, orders, productVariants, type OrderStatus, type ShippingAddress } from "./schema";
import { MAX_ORDER_MINOR } from "./money";
import { canTransition } from "./status";
import { newOrderRef, phoneDigits } from "./tokens";

/**
 * Order writes shared by checkout (public) and the admin console. Every function takes the
 * database so tests run them on PGlite. Callers do the auth (requireAdmin) and auditing.
 */

export type Customer = { name: string; phone: string; email: string; address: ShippingAddress | null; zoneCode: string | null; note: string };

export type OrderRow = typeof orders.$inferSelect;

export type PlaceResult =
  | { ok: true; order: OrderRow; cart: PricedCart; granted: boolean }
  | { ok: false; message: string; issues?: CartIssue[]; field?: string };

/**
 * Re-prices the cart on the server and creates the order with its items and first event.
 * Any change since the cart was shown (price, stock, removed item) stops the order so the
 * buyer sees it first. Free digital-only orders are paid and granted straight away.
 */
export async function placeOrder(
  db: Db,
  input: { lines: CartLine[]; customer: Customer },
  /** `strings`: the buyer-facing messages (Admin → Texts); defaults when omitted. */
  opts: { includeSamples: boolean; config: ShopConfig; expectedTotal?: number; strings?: Partial<Record<string, string>> },
): Promise<PlaceResult> {
  const s = opts.strings ?? {};
  const catalogue = await dbCatalogueFor(db, input.lines.map((l) => l.variantId), { includeSamples: opts.includeSamples });
  const cart = priceCart(input.lines, catalogue, s);
  if (cart.issues.length) return { ok: false, message: t(s, "shop.checkout.err.cart_changed"), issues: cart.issues };
  if (!cart.lines.length) return { ok: false, message: t(s, "shop.cart.empty") };

  const c = input.customer;
  let zone: ShopConfig["zones"][number] | null = null;
  if (cart.hasPhysical) {
    if (!c.address) return { ok: false, message: t(s, "shop.checkout.err.address"), field: "line1" };
    zone = opts.config.zones.find((z) => z.code === c.zoneCode) ?? null;
    if (!zone) return { ok: false, message: t(s, "shop.checkout.err.zone"), field: "zone" };
  }
  const shippingFee = zone?.fee ?? 0;
  const total = cart.subtotal + shippingFee;
  if (total > MAX_ORDER_MINOR) return { ok: false, message: t(s, "shop.checkout.err.too_large") };
  if (opts.expectedTotal !== undefined && opts.expectedTotal !== total) {
    return { ok: false, message: t(s, "shop.checkout.err.total_changed") };
  }
  const free = total === 0;
  const grantNow = free && !cart.hasPhysical;
  const now = new Date();

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const order = await db.transaction(async (tx) => {
        const [o] = await tx
          .insert(orders)
          .values({
            ref: newOrderRef(),
            status: grantNow ? "granted" : "placed",
            paymentStatus: free ? "paid" : "unpaid",
            paymentMethod: free ? "free" : "cod",
            paidAt: free ? now : null,
            name: c.name,
            phone: c.phone,
            phoneDigits: phoneDigits(c.phone),
            email: c.email.toLowerCase(),
            address: cart.hasPhysical ? c.address : null,
            zoneCode: zone?.code ?? null,
            zoneName: zone?.name ?? null,
            currency: opts.config.currency,
            subtotal: cart.subtotal,
            shippingFee,
            total,
            note: c.note,
            hasPhysical: cart.hasPhysical,
            hasDigital: cart.hasDigital,
          })
          .returning();
        await tx.insert(orderItems).values(
          cart.lines.map((l) => ({
            orderId: o.id,
            productId: l.productId,
            variantId: l.variantId,
            productName: l.productName,
            variantLabel: l.variantLabel,
            sku: l.sku,
            type: l.type,
            unitPrice: l.unitPrice,
            qty: l.qty,
            lineTotal: l.lineTotal,
            grantedAt: grantNow && l.type === "digital" ? now : null,
          })),
        );
        await tx.insert(orderEvents).values([
          { orderId: o.id, kind: "status" as const, status: "placed" as const, note: t(s, free ? "shop.order.note.placed_free" : cart.hasPhysical ? "shop.order.note.placed_cod" : "shop.order.note.placed_unpaid") },
          ...(grantNow ? [{ orderId: o.id, kind: "grant" as const, status: "granted" as const, note: t(s, "shop.order.note.free_granted") }] : []),
        ]);
        return o;
      });
      await upsertContact(db, { email: c.email, name: c.name, phone: c.phone, type: "general", source: "order" });
      return { ok: true, order, cart, granted: grantNow };
    } catch (err) {
      if (isUniqueViolation(err) && attempt < 3) continue; // ref collision: try a new one
      throw err;
    }
  }
  throw new Error("Could not create a unique order reference");
}

export type TransitionResult = { ok: true; order: OrderRow; grantedItemIds: string[] } | { ok: false; message: string };

async function loadOrder(db: Db, id: string) {
  const [o] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  return o ?? null;
}

/**
 * Moves an order along the status machine (./status). Confirming a physical order takes the
 * stock (all or nothing); cancelling gives it back. Granting a digital-only order needs payment.
 */
export async function transitionOrder(db: Db, id: string, to: OrderStatus, actorId: string | null, note = ""): Promise<TransitionResult> {
  const order = await loadOrder(db, id);
  if (!order) return { ok: false, message: "This order no longer exists." };
  if (!canTransition(order.status, to, order)) {
    return { ok: false, message: `An order that is ${order.status} can't move to ${to}.` };
  }
  const now = new Date();
  try {
    const result = await db.transaction(async (tx) => {
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(asc(orderItems.productName));
      let stockCommitted = order.stockCommitted;

      if (to === "confirmed" && order.hasPhysical && !order.stockCommitted) {
        for (const it of items) {
          if (it.type !== "physical" || !it.variantId) continue;
          const taken = await tx
            .update(productVariants)
            .set({ stock: sql`${productVariants.stock} - ${it.qty}` })
            .where(and(eq(productVariants.id, it.variantId), isNotNull(productVariants.stock), sql`${productVariants.stock} >= ${it.qty}`))
            .returning({ id: productVariants.id });
          if (!taken.length) {
            const [v] = await tx.select({ stock: productVariants.stock }).from(productVariants).where(eq(productVariants.id, it.variantId));
            if (v && v.stock !== null) throw new StockError(`Not enough stock for ${it.productName}${it.variantLabel ? ` (${it.variantLabel})` : ""}: ${v.stock} left.`);
          }
        }
        stockCommitted = true;
      }
      if (to === "cancelled" && order.stockCommitted) {
        for (const it of items) {
          if (it.type !== "physical" || !it.variantId) continue;
          await tx
            .update(productVariants)
            .set({ stock: sql`${productVariants.stock} + ${it.qty}` })
            .where(and(eq(productVariants.id, it.variantId), isNotNull(productVariants.stock)));
        }
        stockCommitted = false;
      }

      const [updated] = await tx
        .update(orders)
        .set({ status: to, stockCommitted, updatedAt: now })
        .where(and(eq(orders.id, id), eq(orders.status, order.status)))
        .returning();
      if (!updated) throw new StockError("Someone else changed this order just now. Reload and try again.");

      let grantedItemIds: string[] = [];
      if (to === "granted") grantedItemIds = await grantDigital(tx as unknown as Db, id, now);
      await tx.insert(orderEvents).values({ orderId: id, kind: "status", status: to, note, actorId });
      return { order: updated, grantedItemIds };
    });
    return { ok: true, ...result };
  } catch (err) {
    if (err instanceof StockError) return { ok: false, message: err.message };
    throw err;
  }
}

class StockError extends Error {}

/** Marks digital items of an order as granted (once). Returns the newly granted item ids. */
async function grantDigital(db: Db, orderId: string, now: Date): Promise<string[]> {
  const rows = await db
    .update(orderItems)
    .set({ grantedAt: now })
    .where(and(eq(orderItems.orderId, orderId), eq(orderItems.type, "digital"), isNull(orderItems.grantedAt)))
    .returning({ id: orderItems.id });
  return rows.map((r) => r.id);
}

/**
 * Admin collected the cash (or confirmed payment): sets paid and paid_at. Digital items unlock
 * now; a digital-only order moves to `granted`. Cancelled or returned orders can't be paid.
 * `strings`: the buyer-facing history notes (Admin → Texts); defaults when omitted.
 */
export async function markPaid(db: Db, id: string, actorId: string | null, strings: Partial<Record<string, string>> = {}): Promise<TransitionResult> {
  const order = await loadOrder(db, id);
  if (!order) return { ok: false, message: "This order no longer exists." };
  if (order.paymentStatus === "paid") return { ok: false, message: "This order is already paid." };
  if (order.status === "cancelled" || order.status === "returned") return { ok: false, message: `A ${order.status} order can't be marked paid.` };
  const now = new Date();
  return db.transaction(async (tx) => {
    const toGranted = !order.hasPhysical && (order.status === "placed" || order.status === "confirmed");
    // Compare-and-set on the status read above too: a cancel that lands in between must win,
    // or a cancelled digital order would be paid, granted and its downloads unlocked.
    const [updated] = await tx
      .update(orders)
      .set({ paymentStatus: "paid", paidAt: now, ...(toGranted ? { status: "granted" as const } : {}), updatedAt: now })
      .where(and(eq(orders.id, id), eq(orders.paymentStatus, "unpaid"), eq(orders.status, order.status)))
      .returning();
    if (!updated) return { ok: false as const, message: "This order changed in the meantime. Reload and try again." };
    await tx.insert(orderEvents).values({ orderId: id, kind: "payment", note: t(strings, order.hasPhysical ? "shop.order.note.cash_collected" : "shop.order.note.payment_confirmed"), actorId });
    const grantedItemIds = order.hasDigital ? await grantDigital(tx as unknown as Db, id, now) : [];
    if (toGranted) await tx.insert(orderEvents).values({ orderId: id, kind: "grant", status: "granted", note: t(strings, "shop.order.note.access_granted"), actorId });
    return { ok: true as const, order: updated, grantedItemIds };
  });
}

export async function addOrderNote(db: Db, id: string, note: string, actorId: string | null, internal = true) {
  const order = await loadOrder(db, id);
  if (!order) return false;
  await db.insert(orderEvents).values({ orderId: id, kind: "note", note, internal, actorId });
  return true;
}

export async function orderWithDetails(db: Db, where: { id?: string; ref?: string }) {
  const cond = where.id ? eq(orders.id, where.id) : eq(orders.ref, where.ref ?? "");
  const [order] = await db.select().from(orders).where(cond).limit(1);
  if (!order) return null;
  const [items, events] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, order.id)).orderBy(asc(orderItems.productName)),
    db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id)).orderBy(asc(orderEvents.createdAt)),
  ]);
  return { order, items, events };
}

export type OrderDetails = NonNullable<Awaited<ReturnType<typeof orderWithDetails>>>;

/** Tracker lookup: the ref plus the email or phone used at checkout must both match. */
export async function findOrderForCustomer(db: Db, ref: string, contact: string) {
  const r = ref.trim().toUpperCase();
  if (!/^SX-[0-9A-Z]{8}$/.test(r)) return null;
  const details = await orderWithDetails(db, { ref: r });
  if (!details) return null;
  const c = contact.trim();
  const byEmail = c.includes("@") && c.toLowerCase() === details.order.email;
  const digits = phoneDigits(c);
  const byPhone = !c.includes("@") && digits.length >= 7 && digits === details.order.phoneDigits;
  return byEmail || byPhone ? details : null;
}
