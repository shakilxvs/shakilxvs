import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "../../lib/db/schema/auth";
import { contentStatusEnum, type ImageRef } from "../../lib/db/schema/content";
import type { SeoFields } from "../../lib/db/schema/site";

/**
 * Shop tables (Phase 7b, shop.shakilxvs.com). Owned by src/modules/shop.
 * Money is stored as integers in minor units (poisha for BDT, cents for USD), with the currency
 * snapshotted on every order. The shop is separate from the invoices/payment-proof flow.
 */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};
const editedBy = { updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }) };

export const PRODUCT_TYPES = ["physical", "digital"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];
export const productTypeEnum = pgEnum("shop_product_type", PRODUCT_TYPES);

export const PRICINGS = ["free", "paid"] as const;
export type Pricing = (typeof PRICINGS)[number];
export const pricingEnum = pgEnum("shop_product_pricing", PRICINGS);

/** Order lifecycle. `granted` is the end state of a digital-only order (files unlocked). */
export const ORDER_STATUSES = ["placed", "confirmed", "packed", "shipped", "delivered", "cancelled", "returned", "granted"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const orderStatusEnum = pgEnum("shop_order_status", ORDER_STATUSES);

export const PAYMENT_STATUSES = ["unpaid", "paid"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const paymentStatusEnum = pgEnum("shop_payment_status", PAYMENT_STATUSES);

/** cod = Cash on Delivery (the default); free = nothing to pay. A gateway needs owner approval first. */
export const PAYMENT_METHODS = ["cod", "free"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const ORDER_EVENT_KINDS = ["status", "payment", "note", "email", "grant"] as const;
export type OrderEventKind = (typeof ORDER_EVENT_KINDS)[number];

// ---------------------------------------------------------------- settings and zones

/** One row (id 1) of shop settings. The on/off switch lives in site_settings.shop_enabled. */
export const shopSettings = pgTable(
  "shop_settings",
  {
    id: smallint("id").primaryKey().default(1),
    /** ISO 4217 code used for new prices and orders. */
    currency: text("currency").notNull().default("BDT"),
    /** Variants at or below this stock show on the dashboard alert. */
    lowStockAt: integer("low_stock_at").notNull().default(3),
    /** One line shown at checkout, e.g. "Pay the rider in cash when it arrives." */
    codNote: text("cod_note").notNull().default(""),
    ...editedBy,
    ...timestamps,
  },
  (t) => [check("shop_settings_single_row", sql`${t.id} = 1`)],
);

/** Flat delivery rates (inside Dhaka / outside Dhaka), editable in admin. */
export const shippingZones = pgTable(
  "shipping_zones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    fee: integer("fee").notNull().default(0),
    /** e.g. "1–2 days". */
    eta: text("eta").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    ...timestamps,
  },
  (t) => [uniqueIndex("shipping_zones_code_key").on(t.code), check("shipping_zones_fee_min", sql`${t.fee} >= 0`)],
);

// ---------------------------------------------------------------- drops and products

/** A named, dated release ("Drop 01: Studio Tees"). Never called a catalogue or collection. */
export const drops = pgTable(
  "drops",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    number: integer("number").notNull().default(1),
    releasedOn: date("released_on"),
    /** Markdown subset (src/lib/markdown.ts). */
    story: text("story").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    status: contentStatusEnum("status").notNull().default("draft"),
    sample: boolean("sample").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...editedBy,
    ...timestamps,
  },
  (t) => [uniqueIndex("drops_slug_key").on(t.slug), index("drops_status_order_idx").on(t.status, t.sortOrder)],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    type: productTypeEnum("type").notNull().default("physical"),
    pricing: pricingEnum("pricing").notNull().default("paid"),
    /** Minor units. 0 when pricing is free. */
    price: integer("price").notNull().default(0),
    /** Optional "was" price, minor units. */
    compareAt: integer("compare_at"),
    dropId: uuid("drop_id").references(() => drops.id, { onDelete: "set null" }),
    /** One line for the grid. */
    summary: text("summary").notNull().default(""),
    /** Markdown subset (src/lib/markdown.ts). */
    description: text("description").notNull().default(""),
    media: jsonb("media").$type<ImageRef[]>().notNull().default([]),
    /** Physical only, for couriers. */
    weightGrams: integer("weight_grams"),
    /** Per-product search fields (Phase 5c). */
    seo: jsonb("seo").$type<SeoFields>(),
    sortOrder: integer("sort_order").notNull().default(0),
    status: contentStatusEnum("status").notNull().default("draft"),
    /** Sample item: Sample badge in the admin only, shown while sample content is on. */
    sample: boolean("sample").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...editedBy,
    ...timestamps,
  },
  (t) => [
    uniqueIndex("products_slug_key").on(t.slug),
    index("products_status_order_idx").on(t.status, t.sortOrder),
    index("products_drop_idx").on(t.dropId),
    check("products_price_min", sql`${t.price} >= 0`),
    check("products_free_is_zero", sql`${t.pricing} <> 'free' or ${t.price} = 0`),
  ],
);

/**
 * Every product has at least one variant (physical: size/colour/stock; digital: one row with
 * unlimited stock). Cart lines point at a variant. Removed variants are archived, not deleted.
 */
export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    size: text("size").notNull().default(""),
    colour: text("colour").notNull().default(""),
    sku: text("sku"),
    /** null = unlimited (digital). */
    stock: integer("stock"),
    sortOrder: integer("sort_order").notNull().default(0),
    archived: boolean("archived").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    index("product_variants_product_idx").on(t.productId),
    uniqueIndex("product_variants_sku_key").on(t.sku),
    check("product_variants_stock_min", sql`${t.stock} is null or ${t.stock} >= 0`),
  ],
);

/** Private Cloudinary file (type=authenticated) delivered for a digital product. */
export const digitalAssets = pgTable(
  "digital_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    publicId: text("public_id").notNull(),
    resourceType: text("resource_type").notNull().default("raw"),
    format: text("format").notNull().default(""),
    bytes: integer("bytes"),
    /** Name the buyer sees, e.g. "Brand workbook.pdf". */
    filename: text("filename").notNull(),
    archived: boolean("archived").notNull().default(false),
    ...timestamps,
  },
  (t) => [index("digital_assets_product_idx").on(t.productId)],
);

// ---------------------------------------------------------------- orders

export type ShippingAddress = { line1: string; area: string; city: string; postcode: string };

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Public reference, e.g. SX-7K2P9QXA. */
    ref: text("ref").notNull(),
    status: orderStatusEnum("status").notNull().default("placed"),
    paymentStatus: paymentStatusEnum("payment_status").notNull().default("unpaid"),
    paymentMethod: text("payment_method").$type<PaymentMethod>().notNull().default("cod"),
    /** Set by an admin when the cash is collected (or at placement for free orders). */
    paidAt: timestamp("paid_at", { withTimezone: true }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    /** Digits only, for the tracker lookup. */
    phoneDigits: text("phone_digits").notNull(),
    email: text("email").notNull(),
    address: jsonb("address").$type<ShippingAddress | null>(),
    zoneCode: text("zone_code"),
    zoneName: text("zone_name"),
    currency: text("currency").notNull(),
    subtotal: integer("subtotal").notNull(),
    shippingFee: integer("shipping_fee").notNull().default(0),
    total: integer("total").notNull(),
    note: text("note").notNull().default(""),
    hasPhysical: boolean("has_physical").notNull().default(false),
    hasDigital: boolean("has_digital").notNull().default(false),
    /** True once stock was taken for this order (on confirm); cancelling gives it back. */
    stockCommitted: boolean("stock_committed").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("orders_ref_key").on(t.ref),
    index("orders_status_idx").on(t.status, t.createdAt),
    index("orders_created_idx").on(t.createdAt),
    check("orders_total_min", sql`${t.total} >= 0`),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    /** Snapshots at the time of the order. */
    productName: text("product_name").notNull(),
    variantLabel: text("variant_label").notNull().default(""),
    sku: text("sku"),
    type: productTypeEnum("type").notNull(),
    unitPrice: integer("unit_price").notNull(),
    qty: integer("qty").notNull(),
    lineTotal: integer("line_total").notNull(),
    /** Digital items: set when access was granted (download link emailed). */
    grantedAt: timestamp("granted_at", { withTimezone: true }),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), check("order_items_qty_min", sql`${t.qty} > 0`)],
);

/** Append-only history of an order: status moves, payment, notes, emails, grants. */
export const orderEvents = pgTable(
  "order_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    kind: text("kind").$type<OrderEventKind>().notNull(),
    status: orderStatusEnum("status"),
    note: text("note").notNull().default(""),
    /** Internal notes are never shown on the public tracker. */
    internal: boolean("internal").notNull().default(false),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId, t.createdAt)],
);
