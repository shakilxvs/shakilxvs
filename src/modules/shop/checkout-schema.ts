import { z } from "zod";
import { t } from "@/modules/site/strings";
import { cartSchema } from "./cart";

type Copy = Partial<Record<string, string>>;

/**
 * Checkout form fields. The address fields are required only when the cart has physical items (checked in the action).
 * Messages come from Admin → Texts when the action passes `strings`; the defaults otherwise.
 */
export function makeCheckoutSchema(strings: Copy = {}) {
  const tooLong = (max: number) => ({ error: t(strings, "form.common.err.too_long", { max }) });
  const opt = (max: number) => z.string().trim().max(max, tooLong(max)).default("");
  return z.object({
    name: z.string().trim().min(1, { error: t(strings, "shop.checkout.err.name") }).max(120, tooLong(120)),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9 ()-]{6,19}$/, { error: t(strings, "shop.checkout.err.phone") }),
    email: z.email({ error: t(strings, "shop.checkout.err.email") }).max(200),
    line1: opt(200),
    area: opt(120),
    city: opt(80),
    postcode: opt(12),
    zone: opt(40),
    note: opt(500),
    cart: z
      .string()
      .max(4000)
      .transform((s, ctx) => {
        try {
          return JSON.parse(s) as unknown;
        } catch {
          ctx.addIssue({ code: "custom", message: t(strings, "shop.checkout.err.cart_unreadable") });
          return z.NEVER;
        }
      })
      .pipe(cartSchema.min(1, { error: t(strings, "shop.cart.empty") })),
    expectedTotal: z.coerce.number().int().min(0).optional(),
  });
}

export const checkoutSchema = makeCheckoutSchema();

/** Order tracker lookup: the order number plus the email or phone used at checkout. */
export function makeTrackSchema(strings: Copy = {}) {
  return z.object({
    ref: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^SX-[0-9A-Z]{8}$/, { error: t(strings, "shop.track.err.ref") }),
    contact: z.string().trim().min(5, { error: t(strings, "shop.track.err.contact") }).max(200),
  });
}

export const trackSchema = makeTrackSchema();
