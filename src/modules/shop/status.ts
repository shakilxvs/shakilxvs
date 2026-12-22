import type { OrderStatus } from "./schema";

/**
 * The order status machine.
 * - Physical (or mixed) orders: placed → confirmed → packed → shipped → delivered.
 *   Cancel before shipping; a shipped or delivered order can be returned.
 * - Digital-only orders: placed → confirmed → granted. Granting needs the order to be paid
 *   (free orders are paid at placement and granted straight away).
 */
export type OrderShape = { hasPhysical: boolean; paymentStatus: "unpaid" | "paid" };

const PHYSICAL: Record<OrderStatus, OrderStatus[]> = {
  placed: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: [],
  returned: [],
  granted: [],
};

const DIGITAL: Record<OrderStatus, OrderStatus[]> = {
  placed: ["confirmed", "granted", "cancelled"],
  confirmed: ["granted", "cancelled"],
  packed: [],
  shipped: [],
  delivered: [],
  cancelled: [],
  returned: [],
  granted: [],
};

export function nextStatuses(current: OrderStatus, order: OrderShape): OrderStatus[] {
  const next = (order.hasPhysical ? PHYSICAL : DIGITAL)[current];
  return order.hasPhysical ? next : next.filter((s) => s !== "granted" || order.paymentStatus === "paid");
}

export function canTransition(from: OrderStatus, to: OrderStatus, order: OrderShape): boolean {
  return nextStatuses(from, order).includes(to);
}

/** The happy path shown as a stepper on the tracker and in admin. */
export function stepsFor(order: { hasPhysical: boolean }): OrderStatus[] {
  return order.hasPhysical ? ["placed", "confirmed", "packed", "shipped", "delivered"] : ["placed", "confirmed", "granted"];
}

export function isClosed(status: OrderStatus) {
  return status === "cancelled" || status === "returned" || status === "delivered" || status === "granted";
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: "Placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
  granted: "Download ready",
};

/** One line for the customer per status (tracker and status email). */
export const STATUS_LINE: Record<OrderStatus, string> = {
  placed: "We have your order and will confirm it soon.",
  confirmed: "Your order is confirmed.",
  packed: "Your order is packed and waiting for the courier.",
  shipped: "Your order is on its way.",
  delivered: "Your order was delivered. Enjoy it.",
  cancelled: "This order was cancelled.",
  returned: "This order was returned.",
  granted: "Your files are ready to download.",
};
