import { z } from "zod";
import { cartSchema } from "./cart";

const text = (label: string, max: number) => z.string().trim().min(1, { error: `Add ${label}.` }).max(max, { error: `Keep it under ${max} characters.` });
const opt = (max: number) => z.string().trim().max(max, { error: `Keep it under ${max} characters.` }).default("");

/** Checkout form fields. The address fields are required only when the cart has physical items (checked in the action). */
export const checkoutSchema = z.object({
  name: text("your name", 120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 ()-]{6,19}$/, { error: "Add a phone number we can call, e.g. 01700 000000." }),
  email: z.email({ error: "Add a valid email: your receipt and any downloads go there." }).max(200),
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
        ctx.addIssue({ code: "custom", message: "Your cart could not be read. Reload the page." });
        return z.NEVER;
      }
    })
    .pipe(cartSchema.min(1, { error: "Your cart is empty." })),
  expectedTotal: z.coerce.number().int().min(0).optional(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const trackSchema = z.object({
  ref: z.string().trim().toUpperCase().regex(/^SX-[0-9A-Z]{8}$/, { error: "Use the order number from your email, like SX-7K2P9QXA." }),
  contact: z.string().trim().min(5, { error: "Add the email or phone number you ordered with." }).max(200),
});
