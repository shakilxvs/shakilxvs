import { eq } from "drizzle-orm";
import { isValidElement, type ReactNode } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, roles, siteSettings, users } from "@/lib/db/schema";
import { orderEvents, orderItems, orders, products, productVariants } from "@/modules/shop/schema";

// Real Postgres (in-memory PGlite), real requireRole. Only the session, Next's request/cache
// APIs and after() are stubbed.
const state = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  process.env.CONTENT_SOURCE = "db";
  return {
    session: null as null | { user: { id: string; email: string; twoFactorEnabled: boolean }; session: { createdAt: Date } },
    tags: [] as string[],
    after: [] as (() => unknown)[],
  };
});

class RedirectError extends Error {
  constructor(public url: string) {
    super(`REDIRECT ${url}`);
  }
}
class NotFoundError extends Error {}

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "vitest" }), draftMode: async () => ({ isEnabled: false }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  },
  notFound: () => {
    throw new NotFoundError("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({
  updateTag: (t: string) => void state.tags.push(t),
  revalidateTag: (t: string) => void state.tags.push(t),
  revalidatePath: () => {},
  unstable_cache: (fn: () => unknown) => fn,
}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => unknown) => void state.after.push(fn) }));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => state.session } }) }));

const { setDb } = await import("@/lib/db");
const { seedShop } = await import("@/modules/shop/seed");
const { placeOrder, transitionOrder, markPaid, findOrderForCustomer } = await import("@/modules/shop/orders");
const { dbShopConfig, dbCatalogueFor } = await import("@/modules/shop/repo");
const { saveProduct, setShopEnabled, updateOrder } = await import("@/modules/shop/admin-actions");
const { SiteFooter } = await import("@/components/site/site-footer");
const { default: sitemap } = await import("@/app/sitemap");
const { GET: llms } = await import("@/app/llms.txt/route");

let db: Db;
let ownerId: string;
let strangerId: string;

const IDLE = { status: "idle" } as const;
const customer = {
  name: "Ayesha Rahman",
  phone: "01700 000000",
  email: "Ayesha@Example.com",
  address: { line1: "House 1, Road 2", area: "Dhanmondi", city: "Dhaka", postcode: "1209" },
  zoneCode: "dhaka",
  note: "",
};

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
function signIn(id: string, email: string) {
  state.session = { user: { id, email, twoFactorEnabled: true }, session: { createdAt: new Date() } };
}
async function variant(sku: string) {
  const [v] = await db.select().from(productVariants).where(eq(productVariants.sku, sku));
  return v!;
}
async function digitalVariant() {
  const [p] = await db.select().from(products).where(eq(products.slug, "sample-field-notes-pdf"));
  const [v] = await db.select().from(productVariants).where(eq(productVariants.productId, p!.id));
  return v!;
}
async function setOpen(on: boolean) {
  await db.insert(siteSettings).values({ id: 1, shopEnabled: on }).onConflictDoUpdate({ target: siteSettings.id, set: { shopEnabled: on } });
}
/** Every href in a rendered server component tree (components are not invoked). */
function hrefs(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(hrefs);
  if (!isValidElement(node)) return [];
  const props = node.props as { href?: unknown; children?: ReactNode };
  return [...(typeof props.href === "string" ? [props.href] : []), ...hrefs(props.children)];
}

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  setDb(db);
  await db.insert(siteSettings).values({ id: 1, showPlaceholders: true }).onConflictDoNothing();
  await seedShop(db);
  const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  const [stranger] = await db.insert(users).values({ name: "Client", email: "client@example.com" }).returning();
  ownerId = owner!.id;
  strangerId = stranger!.id;
  await db.insert(roles).values([
    { userId: ownerId, role: "admin" },
    { userId: strangerId, role: "client" },
  ]);
});

beforeEach(() => {
  state.session = null;
  state.tags = [];
  state.after = [];
});

describe("seedShop", () => {
  it("adds labelled sample products in one sample Drop, and is idempotent", async () => {
    const rows = await db.select().from(products);
    expect(rows).toHaveLength(3);
    expect(rows.every((p) => p.sample && p.status === "published")).toBe(true);
    expect(new Set(rows.map((p) => p.dropId)).size).toBe(1);
    expect(await seedShop(db)).toEqual({ inserted: 0, total: 3 });
  });

  it("hides samples from the catalogue while placeholders are off", async () => {
    const v = await variant("SAMPLE-TEE-M");
    expect((await dbCatalogueFor(db, [v.id], { includeSamples: false })).get(v.id)?.available).toBe(false);
    expect((await dbCatalogueFor(db, [v.id], { includeSamples: true })).get(v.id)?.available).toBe(true);
  });
});

describe("placeOrder", () => {
  it("re-prices on the server and records a COD order", async () => {
    const config = await dbShopConfig(db);
    const tee = await variant("SAMPLE-TEE-M");
    const r = await placeOrder(db, { lines: [{ variantId: tee.id, qty: 2 }], customer }, { includeSamples: true, config });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const fee = config.zones.find((z) => z.code === "dhaka")!.fee;
    expect(r.order).toMatchObject({ status: "placed", paymentStatus: "unpaid", paymentMethod: "cod", subtotal: 240000, shippingFee: fee, total: 240000 + fee, email: "ayesha@example.com", phoneDigits: "01700000000" });
    expect(r.order.ref).toMatch(/^SX-/);
    // Placing an order does not take stock; confirming does.
    expect((await variant("SAMPLE-TEE-M")).stock).toBe(tee.stock);
  });

  it("refuses a total that moved since checkout opened", async () => {
    const tee = await variant("SAMPLE-TEE-M");
    const r = await placeOrder(db, { lines: [{ variantId: tee.id, qty: 1 }], customer }, { includeSamples: true, config: await dbShopConfig(db), expectedTotal: 1 });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("total changed") });
  });

  it("refuses sold-out items, and physical orders without an address or zone", async () => {
    const config = await dbShopConfig(db);
    const xl = await variant("SAMPLE-TEE-XL");
    expect(await placeOrder(db, { lines: [{ variantId: xl.id, qty: 1 }], customer }, { includeSamples: true, config })).toMatchObject({ ok: false, issues: [{ kind: "sold_out" }] });
    const m = await variant("SAMPLE-TEE-M");
    expect(await placeOrder(db, { lines: [{ variantId: m.id, qty: 1 }], customer: { ...customer, address: null } }, { includeSamples: true, config })).toMatchObject({ ok: false, field: "line1" });
    expect(await placeOrder(db, { lines: [{ variantId: m.id, qty: 1 }], customer: { ...customer, zoneCode: "moon" } }, { includeSamples: true, config })).toMatchObject({ ok: false, field: "zone" });
  });

  it("grants free digital orders at once", async () => {
    const pdf = await digitalVariant();
    const r = await placeOrder(db, { lines: [{ variantId: pdf.id, qty: 3 }], customer: { ...customer, address: null, zoneCode: null } }, { includeSamples: true, config: await dbShopConfig(db) });
    expect(r).toMatchObject({ ok: true, granted: true, order: { status: "granted", paymentStatus: "paid", paymentMethod: "free", total: 0, hasPhysical: false } });
    if (!r.ok) return;
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, r.order.id));
    expect(items).toMatchObject([{ qty: 1, grantedAt: expect.any(Date) }]);
  });
});

describe("stock and status", () => {
  async function newOrder(sku: string, qty: number) {
    const v = await variant(sku);
    const r = await placeOrder(db, { lines: [{ variantId: v.id, qty }], customer }, { includeSamples: true, config: await dbShopConfig(db) });
    if (!r.ok) throw new Error(r.message);
    return r.order;
  }

  it("takes stock on confirm and gives it back on cancel", async () => {
    const before = (await variant("SAMPLE-RUN-42")).stock!;
    const o = await newOrder("SAMPLE-RUN-42", 2);
    expect(await transitionOrder(db, o.id, "confirmed", ownerId)).toMatchObject({ ok: true, order: { status: "confirmed", stockCommitted: true } });
    expect((await variant("SAMPLE-RUN-42")).stock).toBe(before - 2);
    // Moving on does not take it twice.
    await transitionOrder(db, o.id, "packed", ownerId);
    expect((await variant("SAMPLE-RUN-42")).stock).toBe(before - 2);
    expect(await transitionOrder(db, o.id, "cancelled", ownerId)).toMatchObject({ ok: true, order: { stockCommitted: false } });
    expect((await variant("SAMPLE-RUN-42")).stock).toBe(before);
  });

  it("refuses to confirm more than is in stock, changing nothing", async () => {
    const a = await newOrder("SAMPLE-RUN-43", 2);
    const b = await newOrder("SAMPLE-RUN-43", 1);
    // Someone sold the last pair elsewhere.
    await db.update(productVariants).set({ stock: 2 }).where(eq(productVariants.sku, "SAMPLE-RUN-43"));
    expect((await transitionOrder(db, a.id, "confirmed", ownerId)).ok).toBe(true);
    expect(await transitionOrder(db, b.id, "confirmed", ownerId)).toMatchObject({ ok: false, message: expect.stringContaining("0 left") });
    expect((await variant("SAMPLE-RUN-43")).stock).toBe(0);
    const [still] = await db.select().from(orders).where(eq(orders.id, b.id));
    expect(still).toMatchObject({ status: "placed", stockCommitted: false });
  });

  it("follows the status machine and records each step", async () => {
    const o = await newOrder("SAMPLE-TEE-L", 1);
    expect(await transitionOrder(db, o.id, "shipped", ownerId)).toMatchObject({ ok: false });
    for (const s of ["confirmed", "packed", "shipped", "delivered"] as const) {
      expect(await transitionOrder(db, o.id, s, ownerId)).toMatchObject({ ok: true, order: { status: s } });
    }
    expect(await transitionOrder(db, o.id, "cancelled", ownerId)).toMatchObject({ ok: false });
    const events = await db.select().from(orderEvents).where(eq(orderEvents.orderId, o.id));
    expect(events.filter((e) => e.kind === "status").map((e) => e.status)).toEqual(["placed", "confirmed", "packed", "shipped", "delivered"]);
    expect(await markPaid(db, o.id, ownerId)).toMatchObject({ ok: true, order: { paymentStatus: "paid", paidAt: expect.any(Date) } });
    expect(await markPaid(db, o.id, ownerId)).toMatchObject({ ok: false });
  });

  it("a cancel that lands while a payment is being marked wins (no downloads unlocked)", async () => {
    const pdf = await digitalVariant();
    const [prod] = await db.select().from(products).where(eq(products.id, pdf.productId));
    await db.update(products).set({ pricing: "paid", price: 500 }).where(eq(products.id, prod.id));
    const r = await placeOrder(db, { lines: [{ variantId: pdf.id, qty: 1 }], customer: { ...customer, address: null, zoneCode: null } }, { includeSamples: true, config: await dbShopConfig(db) });
    await db.update(products).set({ pricing: prod.pricing, price: prod.price }).where(eq(products.id, prod.id));
    if (!r.ok) throw new Error(r.message);
    // Another admin cancels between markPaid's read and its write.
    const racing = new Proxy(db, {
      get(target, prop, recv) {
        if (prop === "transaction") {
          return async (fn: Parameters<Db["transaction"]>[0]) => {
            await target.update(orders).set({ status: "cancelled" }).where(eq(orders.id, r.order.id));
            return target.transaction(fn);
          };
        }
        const v = Reflect.get(target, prop, recv);
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
    expect(await markPaid(racing as Db, r.order.id, ownerId)).toMatchObject({ ok: false });
    const [after] = await db.select().from(orders).where(eq(orders.id, r.order.id));
    expect(after).toMatchObject({ status: "cancelled", paymentStatus: "unpaid" });
    expect((await db.select().from(orderItems).where(eq(orderItems.orderId, r.order.id)))[0].grantedAt).toBeNull();
  });

  it("finds an order only with the matching email or phone", async () => {
    const o = await newOrder("SAMPLE-TEE-S", 1);
    expect(await findOrderForCustomer(db, o.ref.toLowerCase(), "AYESHA@example.com")).not.toBeNull();
    expect(await findOrderForCustomer(db, o.ref, "+880 1700-000000")).not.toBeNull();
    expect(await findOrderForCustomer(db, o.ref, "someone@else.com")).toBeNull();
    expect(await findOrderForCustomer(db, o.ref, "01800000000")).toBeNull();
  });
});

describe("admin actions", () => {
  const tee = {
    name: "Night Tee",
    slug: "night-tee",
    type: "physical",
    pricing: "paid",
    price: "1500",
    summary: "",
    description: "",
    variants: JSON.stringify([{ size: "M", colour: "", sku: "NIGHT-M", stock: "4" }]),
    files: "[]",
    media: "[]",
  };

  it("sends signed-out visitors to sign-in and hides the actions from non-admins", async () => {
    await expect(setShopEnabled(IDLE, form({ enabled: "on" }))).rejects.toMatchObject({ url: expect.stringContaining("/sign-in") });
    signIn(strangerId, "client@example.com");
    await expect(setShopEnabled(IDLE, form({ enabled: "on" }))).rejects.toBeInstanceOf(NotFoundError);
    await expect(saveProduct(IDLE, form(tee))).rejects.toBeInstanceOf(NotFoundError);
    await expect(updateOrder(IDLE, form({ id: crypto.randomUUID(), intent: "confirmed", note: "" }))).rejects.toBeInstanceOf(NotFoundError);
    expect(await db.select().from(products).where(eq(products.slug, "night-tee"))).toHaveLength(0);
    expect(await db.select().from(auditLog).where(eq(auditLog.actorId, strangerId))).toHaveLength(0);
  });

  it("creates a product with variants and audits it", async () => {
    signIn(ownerId, "owner@example.com");
    const res = await saveProduct(IDLE, form({ ...tee, intent: "publish" }));
    expect(res).toMatchObject({ status: "ok" });
    const [p] = await db.select().from(products).where(eq(products.slug, "night-tee"));
    expect(p).toMatchObject({ status: "published", price: 150000, sample: false });
    expect(await db.select().from(productVariants).where(eq(productVariants.productId, p!.id))).toMatchObject([{ sku: "NIGHT-M", stock: 4 }]);
    expect((await db.select().from(auditLog).where(eq(auditLog.entityId, p!.id))).map((a) => a.action)).toContain("product.create");
    expect(state.tags).toContain("content:shop");
  });

  it("keeps shop page names out of product slugs", async () => {
    signIn(ownerId, "owner@example.com");
    expect(await saveProduct(IDLE, form({ ...tee, name: "Cart", slug: "cart", variants: JSON.stringify([{ size: "", colour: "", sku: "", stock: "" }]) }))).toMatchObject({
      status: "error",
      fieldErrors: { slug: expect.stringContaining("shop page") },
    });
  });

  it("won't publish a digital product without a file", async () => {
    signIn(ownerId, "owner@example.com");
    const res = await saveProduct(IDLE, form({ ...tee, name: "Zine", slug: "zine", type: "digital", intent: "publish", variants: "[]" }));
    expect(res.status).toBe("error");
  });

  it("moves an order, audits it and queues the buyer email", async () => {
    signIn(ownerId, "owner@example.com");
    const v = await variant("NIGHT-M");
    const r = await placeOrder(db, { lines: [{ variantId: v.id, qty: 1 }], customer }, { includeSamples: true, config: await dbShopConfig(db) });
    if (!r.ok) throw new Error(r.message);
    expect(await updateOrder(IDLE, form({ id: r.order.id, intent: "confirmed" }))).toMatchObject({ status: "ok" });
    expect((await variant("NIGHT-M")).stock).toBe(3);
    expect(state.after).toHaveLength(1);
    const [a] = await db.select().from(auditLog).where(eq(auditLog.entityId, r.order.id));
    expect(a).toMatchObject({ action: "order.status", actorId: ownerId });
    expect(await updateOrder(IDLE, form({ id: r.order.id, intent: "delivered", note: "" }))).toMatchObject({ status: "error" });
    expect(await updateOrder(IDLE, form({ id: r.order.id, intent: "note", note: "Called, will pick up Friday.", public: "on" }))).toMatchObject({ status: "ok" });
    const notes = await db.select().from(orderEvents).where(eq(orderEvents.orderId, r.order.id));
    expect(notes.find((e) => e.kind === "note")).toMatchObject({ internal: false, note: "Called, will pick up Friday." });
  });
});

describe("shop switch", () => {
  const shopLinks = (list: string[]) => list.filter((h) => /\/shop(\/|$)/.test(h));

  it("off: no shop link in the footer, sitemap or llms.txt", async () => {
    await setOpen(false);
    expect(shopLinks(hrefs(await SiteFooter()))).toEqual([]);
    expect(shopLinks((await sitemap()).map((e) => e.url))).toEqual([]);
    const text = await (await llms()).text();
    expect(text).not.toMatch(/\/shop(\/|\)|\s|$)/m);
    expect(text).not.toContain("## Shop");
  });

  it("on: the footer links the shop; samples stay out of the sitemap and llms.txt", async () => {
    signIn(ownerId, "owner@example.com");
    expect(await setShopEnabled(IDLE, form({ enabled: "on" }))).toMatchObject({ status: "ok" });
    expect(state.tags).toEqual(expect.arrayContaining(["content:settings", "content:shop"]));
    expect(shopLinks(hrefs(await SiteFooter()))).toEqual(["/shop"]);
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/shop"))).toBe(true);
    expect(urls.some((u) => u.includes("/shop/night-tee"))).toBe(true);
    expect(urls.some((u) => u.includes("sample-"))).toBe(false);
    const text = await (await llms()).text();
    expect(text).toContain("## Shop");
    expect(text).toContain("Night Tee");
    expect(text).not.toContain("Studio Tee");
    const [a] = await db.select().from(auditLog).where(eq(auditLog.action, "shop.open"));
    expect(a).toMatchObject({ actorId: ownerId });
  });

  it("off again closes it and audits the change", async () => {
    signIn(ownerId, "owner@example.com");
    expect(await setShopEnabled(IDLE, form({}))).toMatchObject({ status: "ok" });
    expect(shopLinks(hrefs(await SiteFooter()))).toEqual([]);
    expect(await db.select().from(auditLog).where(eq(auditLog.action, "shop.close"))).toHaveLength(1);
  });
});
