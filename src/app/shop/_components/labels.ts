import { STRING_DEFS, type StringKey, type Strings } from "@/modules/site/strings";

/**
 * Microcopy keys each shop client component renders (Admin → Texts). Kept out of the client
 * components so server parents can import the lists as values and pass only these keys.
 */
export const CART_COUNT_KEYS = ["shop.cart_link.label", "shop.cart_link.aria_empty", "shop.cart_link.aria_one", "shop.cart_link.aria_many"] as const satisfies readonly StringKey[];

export const BUY_BOX_KEYS = [
  "shop.buy.size",
  "shop.buy.colour",
  "shop.buy.colour_fixed",
  "shop.buy.sold_out_suffix",
  "shop.buy.only_left",
  "shop.buy.digital",
  "shop.buy.unavailable",
  "shop.buy.quantity",
  "shop.buy.in_cart",
  "shop.qty.less",
  "shop.qty.more",
  "shop.qty.limit",
  "shop.buy.add",
  "shop.buy.added",
  "shop.buy.view_cart",
  "shop.stock.unlimited",
  "shop.stock.in",
  "shop.stock.low",
  "shop.stock.out",
] as const satisfies readonly StringKey[];

/** Shared by the cart and checkout (both price the cart in the browser). */
const CART_COMMON_KEYS = [
  "shop.closed",
  "shop.free",
  "shop.cart.empty",
  "shop.cart.empty_hint",
  "shop.cart.back",
  "shop.cart.checking",
  "shop.summary.aria",
  "shop.summary.subtotal",
  "shop.summary.delivery",
] as const satisfies readonly StringKey[];

export const CART_VIEW_KEYS = [
  ...CART_COMMON_KEYS,
  "shop.cart.each",
  "shop.cart.qty_aria",
  "shop.cart.less",
  "shop.cart.more",
  "shop.qty.limit",
  "shop.cart.remove",
  "shop.cart.delivery_later",
  "shop.cart.checkout",
  "shop.cart.pay_cod",
  "shop.cart.pay_free",
  "shop.cart.updated",
] as const satisfies readonly StringKey[];

export const CHECKOUT_KEYS = [
  ...CART_COMMON_KEYS,
  "shop.summary.total",
  "shop.checkout.review_cart",
  "shop.checkout.contact",
  "shop.checkout.name",
  "shop.checkout.phone",
  "shop.checkout.phone_hint",
  "shop.checkout.email",
  "shop.checkout.email_hint",
  "shop.checkout.address",
  "shop.checkout.line1",
  "shop.checkout.area",
  "shop.checkout.city",
  "shop.checkout.postcode",
  "shop.checkout.delivery",
  "shop.checkout.payment",
  "shop.checkout.pay_free_title",
  "shop.checkout.pay_free_text",
  "shop.checkout.pay_cod_title",
  "shop.checkout.pay_cod_text",
  "shop.checkout.pay_later_title",
  "shop.checkout.pay_later_text",
  "shop.checkout.note",
  "shop.checkout.qty",
  "shop.checkout.choose_zone",
  "shop.checkout.submit",
  "shop.checkout.submit_free",
  "shop.checkout.placing",
  "shop.checkout.terms_before",
  "shop.checkout.terms_link",
  "shop.checkout.terms_after",
] as const satisfies readonly StringKey[];

export const TRACK_KEYS = [
  "shop.track.expired",
  "shop.track.ref",
  "shop.track.ref_placeholder",
  "shop.track.contact",
  "shop.track.submit",
  "shop.track.looking",
] as const satisfies readonly StringKey[];

export type Labels<K extends StringKey> = Pick<Strings, K>;
export type CartCountLabels = Labels<(typeof CART_COUNT_KEYS)[number]>;
export type BuyBoxLabels = Labels<(typeof BUY_BOX_KEYS)[number]>;
export type CartViewLabels = Labels<(typeof CART_VIEW_KEYS)[number]>;
export type CheckoutLabels = Labels<(typeof CHECKOUT_KEYS)[number]>;
export type TrackLabels = Labels<(typeof TRACK_KEYS)[number]>;

/** The built-in text for a key list (a client component's fallback when no labels are passed). */
export function defaultsFor<K extends StringKey>(keys: readonly K[]): Labels<K> {
  return Object.fromEntries(keys.map((k) => [k, STRING_DEFS[k].default])) as Labels<K>;
}

export const GALLERY_KEYS = [
  "shop.gallery.aria",
  "shop.gallery.show",
  "shop.gallery.zoom",
  "shop.gallery.prev",
  "shop.gallery.next",
  "shop.gallery.close",
  "shop.gallery.count",
  "shop.gallery.zoom_hint",
] as const satisfies readonly StringKey[];
export type GalleryLabels = Pick<Strings, (typeof GALLERY_KEYS)[number]>;
