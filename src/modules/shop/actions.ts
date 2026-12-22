"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { guardSubmission } from "@/modules/forms/guard";
import { zodFieldErrors } from "@/modules/forms/zod";
import { getShowPlaceholders } from "@/modules/settings";
import { cartSchema, priceCart, type CartIssue, type PricedLine } from "./cart";
import { checkoutSchema, trackSchema } from "./checkout-schema";
import { notifyOrderPlaced } from "./notify";
import { findOrderForCustomer, orderWithDetails, placeOrder } from "./orders";
import { getShopConfig, getShopEnabled } from "./queries";
import { dbCatalogueFor } from "./repo";
import { signToken } from "./tokens";

export type PricedCartView = {
  lines: PricedLine[];
  issues: CartIssue[];
  subtotal: number;
  hasPhysical: boolean;
  currency: string;
  zones: { code: string; name: string; fee: number; eta: string }[];
  codNote: string;
};

/** The cart page and checkout ask the server for current prices and stock (never trusted from the browser). */
export async function priceCartAction(raw: unknown): Promise<PricedCartView | { closed: true }> {
  if (!contentFromDb() || !(await getShopEnabled())) return { closed: true };
  const parsed = cartSchema.safeParse(raw);
  const lines = parsed.success ? parsed.data : [];
  const [includeSamples, config] = await Promise.all([getShowPlaceholders(), getShopConfig()]);
  const catalogue = await dbCatalogueFor(getDb(), lines.map((l) => l.variantId), { includeSamples });
  const cart = priceCart(lines, catalogue);
  return { ...cart, currency: config.currency, zones: config.zones, codNote: config.codNote };
}

export type CheckoutState = {
  status: "idle" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  issues?: CartIssue[];
};

/** Order tracker links after checkout skip the lookup form for 2 hours. */
const CONFIRM_TTL = 2 * 3600 * 1000;

/** Checkout: honeypot, rate limit, Turnstile, then a server-priced COD order. Emails go out after the response. */
export async function placeOrderAction(_prev: CheckoutState, fd: FormData): Promise<CheckoutState> {
  if (!contentFromDb() || !(await getShopEnabled())) return { status: "error", message: "The shop is closed right now." };
  const guard = await guardSubmission("shop-checkout", fd);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "error", message: "Something went wrong. Please try again." };

  const raw = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", message: "Some details need a look.", fieldErrors: zodFieldErrors(parsed.error) };
  const v = parsed.data;

  const db = getDb();
  const [includeSamples, config] = await Promise.all([getShowPlaceholders(), getShopConfig()]);
  const hasAddress = Boolean(v.line1 && v.city);
  const result = await placeOrder(
    db,
    {
      lines: v.cart,
      customer: {
        name: v.name,
        phone: v.phone,
        email: v.email,
        address: hasAddress ? { line1: v.line1, area: v.area, city: v.city, postcode: v.postcode } : null,
        zoneCode: v.zone || null,
        note: v.note,
      },
    },
    { includeSamples, config, expectedTotal: v.expectedTotal },
  );
  if (!result.ok) {
    const fieldErrors: Record<string, string> = {};
    if (result.field === "line1") {
      if (!v.line1) fieldErrors.line1 = "Add the street address.";
      if (!v.city) fieldErrors.city = "Add the city.";
    } else if (result.field) fieldErrors[result.field] = result.message;
    return { status: "error", message: result.message, issues: result.issues, fieldErrors };
  }
  const { order, granted } = result;
  after(async () => {
    const details = await orderWithDetails(db, { id: order.id });
    if (details) await notifyOrderPlaced(db, details, granted);
  });
  const t = signToken(env().authSecret, "order", order.ref, Date.now() + CONFIRM_TTL);
  redirect(`/shop/orders/${order.ref}?t=${encodeURIComponent(t)}&new=1`);
}

export type TrackState = { status: "idle" | "error"; message?: string; fieldErrors?: Record<string, string> };

/**
 * Tracker lookup: ref + the email or phone used at checkout. Rate limited like every public form.
 * A match redirects to the order with a short-lived signed token (nothing is stored in a cookie).
 */
export async function trackOrderAction(_prev: TrackState, fd: FormData): Promise<TrackState> {
  if (!contentFromDb()) return { status: "error", message: "Order tracking is not available right now." };
  const guard = await guardSubmission("shop-track", fd);
  if (!guard.ok) return { status: "error", message: guard.message };
  const parsed = trackSchema.safeParse({ ref: fd.get("ref"), contact: fd.get("contact") });
  if (!parsed.success) return { status: "error", message: "Some details need a look.", fieldErrors: zodFieldErrors(parsed.error) };
  const found = guard.bot ? null : await findOrderForCustomer(getDb(), parsed.data.ref, parsed.data.contact);
  if (!found) return { status: "error", message: "We couldn't find an order with those details. Check the number and the email or phone you used." };
  const t = signToken(env().authSecret, "order", found.order.ref, Date.now() + CONFIRM_TTL);
  redirect(`/shop/orders/${found.order.ref}?t=${encodeURIComponent(t)}`);
}
