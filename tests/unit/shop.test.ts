import { describe, expect, it } from "vitest";
import { MAX_QTY, priceCart, sortSizes, variantLabel, type SellableVariant } from "@/modules/shop/cart";
import { productSchema, shopSettingsSchema } from "@/modules/shop/admin-schema";
import { checkoutSchema, trackSchema } from "@/modules/shop/checkout-schema";
import { privateDownloadUrl } from "@/modules/shop/files";
import { formatMoney, parseMajor, toMajor } from "@/modules/shop/money";
import { canTransition, isClosed, nextStatuses, stepsFor } from "@/modules/shop/status";
import { newOrderRef, phoneDigits, signToken, verifyToken } from "@/modules/shop/tokens";
import { isShopHost, shopPath, stripShopPrefix } from "@/modules/shop/urls";

const v = (id: string, over: Partial<SellableVariant> = {}): SellableVariant => ({
  variantId: id,
  productId: `p-${id}`,
  slug: `s-${id}`,
  productName: `Product ${id}`,
  variantLabel: "M",
  sku: null,
  type: "physical",
  price: 120000,
  stock: 5,
  available: true,
  image: null,
  ...over,
});

describe("sortSizes", () => {
  it("puts clothing sizes in wearing order, whatever order they were added in", () => {
    expect(sortSizes(["M", "L", "XL", "S"])).toEqual(["S", "M", "L", "XL"]);
    expect(sortSizes(["xxl", "xs", "m"])).toEqual(["xs", "m", "xxl"]);
  });
  it("sorts shoe sizes as numbers and leaves anything else as entered", () => {
    expect(sortSizes(["43", "41", "42.5"])).toEqual(["41", "42.5", "43"]);
    expect(sortSizes(["One size", "M"])).toEqual(["One size", "M"]);
    expect(sortSizes(["A4", "A3"])).toEqual(["A4", "A3"]);
  });
});

describe("priceCart", () => {
  it("prices every line from the server, never the browser", () => {
    const cat = new Map([["a", v("a", { price: 120000 })]]);
    const cart = priceCart([{ variantId: "a", qty: 2 }], cat);
    expect(cart.lines).toMatchObject([{ variantId: "a", unitPrice: 120000, qty: 2, lineTotal: 240000 }]);
    expect(cart.subtotal).toBe(240000);
    expect(cart.issues).toEqual([]);
    expect(cart.hasPhysical).toBe(true);
  });

  it("drops unknown, unpublished and sold-out items and says why", () => {
    const cat = new Map([
      ["hidden", v("hidden", { available: false })],
      ["gone", v("gone", { stock: 0 })],
    ]);
    const cart = priceCart(
      [
        { variantId: "missing", qty: 1 },
        { variantId: "hidden", qty: 1 },
        { variantId: "gone", qty: 1 },
      ],
      cat,
    );
    expect(cart.lines).toEqual([]);
    expect(cart.issues.map((i) => i.kind)).toEqual(["gone", "gone", "sold_out"]);
    expect(cart.subtotal).toBe(0);
  });

  it("cuts quantities to stock and merges duplicate lines", () => {
    const cat = new Map([["a", v("a", { stock: 3 })]]);
    const cart = priceCart(
      [
        { variantId: "a", qty: 2 },
        { variantId: "a", qty: 2 },
      ],
      cat,
    );
    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]).toMatchObject({ qty: 3, lineTotal: 360000 });
    expect(cart.issues).toMatchObject([{ kind: "reduced", message: expect.stringContaining("Only 3") }]);
  });

  it("caps merged quantities and keeps unlimited stock", () => {
    const cat = new Map([["a", v("a", { stock: null })]]);
    const cart = priceCart(
      [
        { variantId: "a", qty: MAX_QTY },
        { variantId: "a", qty: MAX_QTY },
      ],
      cat,
    );
    expect(cart.lines[0]!.qty).toBe(MAX_QTY);
  });

  it("tells the stepper how far each line can go: stock, the per-line cap, one file", () => {
    const cat = new Map([
      ["few", v("few", { stock: 2 })],
      ["many", v("many", { stock: 40 })],
      ["open", v("open", { stock: null })],
      ["file", v("file", { type: "digital", stock: null })],
    ]);
    const cart = priceCart(
      ["few", "many", "open", "file"].map((variantId) => ({ variantId, qty: 1 })),
      cat,
    );
    expect(cart.lines.map((l) => l.maxQty)).toEqual([2, MAX_QTY, MAX_QTY, 1]);
  });

  it("sells one copy of a digital file and allows free items", () => {
    const cat = new Map([["d", v("d", { type: "digital", stock: null, price: 0, variantLabel: "" })]]);
    const cart = priceCart([{ variantId: "d", qty: 4 }], cat);
    expect(cart.lines[0]).toMatchObject({ qty: 1, lineTotal: 0 });
    expect(cart).toMatchObject({ hasPhysical: false, hasDigital: true, subtotal: 0 });
  });

  it("labels variants", () => {
    expect(variantLabel({ size: "M", colour: "Ink" })).toBe("M / Ink");
    expect(variantLabel({ size: "", colour: "Ink" })).toBe("Ink");
    expect(variantLabel({ size: "", colour: "" })).toBe("");
  });
});

describe("order status machine", () => {
  const physical = { hasPhysical: true, paymentStatus: "unpaid" as const };
  const digitalUnpaid = { hasPhysical: false, paymentStatus: "unpaid" as const };
  const digitalPaid = { hasPhysical: false, paymentStatus: "paid" as const };

  it("walks physical orders placed → confirmed → packed → shipped → delivered", () => {
    expect(stepsFor(physical)).toEqual(["placed", "confirmed", "packed", "shipped", "delivered"]);
    expect(canTransition("placed", "confirmed", physical)).toBe(true);
    expect(canTransition("confirmed", "packed", physical)).toBe(true);
    expect(canTransition("packed", "shipped", physical)).toBe(true);
    expect(canTransition("shipped", "delivered", physical)).toBe(true);
  });

  it("refuses skipped and backwards steps", () => {
    expect(canTransition("placed", "shipped", physical)).toBe(false);
    expect(canTransition("shipped", "packed", physical)).toBe(false);
    expect(canTransition("delivered", "cancelled", physical)).toBe(false);
    expect(canTransition("placed", "granted", physical)).toBe(false);
  });

  it("cancels before shipping and returns after", () => {
    expect(nextStatuses("packed", physical)).toContain("cancelled");
    expect(nextStatuses("shipped", physical)).toEqual(["delivered", "returned"]);
    expect(nextStatuses("cancelled", physical)).toEqual([]);
    expect(isClosed("delivered")).toBe(true);
    expect(isClosed("shipped")).toBe(false);
  });

  it("grants a digital order only once it is paid", () => {
    expect(nextStatuses("placed", digitalUnpaid)).toEqual(["confirmed", "cancelled"]);
    expect(nextStatuses("placed", digitalPaid)).toEqual(["confirmed", "granted", "cancelled"]);
    expect(canTransition("confirmed", "packed", digitalPaid)).toBe(false);
    expect(stepsFor(digitalPaid)).toEqual(["placed", "confirmed", "granted"]);
  });
});

describe("tokens", () => {
  const secret = "x".repeat(40);
  it("round-trips and expires", () => {
    const t = signToken(secret, "order", "SX-ABCDEFGH", 2_000);
    expect(verifyToken(secret, "order", t, 1_000)).toBe("SX-ABCDEFGH");
    expect(verifyToken(secret, "order", t, 3_000)).toBeNull();
  });
  it("rejects tampering, another purpose and another secret", () => {
    const t = signToken(secret, "order", "SX-ABCDEFGH", Date.now() + 60_000);
    const [body, mac] = t.split(".");
    const forged = `${Buffer.from(Buffer.from(body!, "base64url").toString().replace("SX-ABCDEFGH", "SX-ZZZZZZZZ")).toString("base64url")}.${mac}`;
    expect(verifyToken(secret, "order", forged)).toBeNull();
    expect(verifyToken(secret, "download", t)).toBeNull();
    expect(verifyToken("y".repeat(40), "order", t)).toBeNull();
    expect(verifyToken(secret, "order", "garbage")).toBeNull();
  });
  it("makes readable order numbers and normalises phones", () => {
    expect(newOrderRef()).toMatch(/^SX-[23456789A-HJ-NP-Z]{8}$/);
    expect(phoneDigits("+880 1700-000000")).toBe("01700000000");
    expect(phoneDigits("01700 000000")).toBe("01700000000");
  });
});

describe("money", () => {
  it("parses and formats minor units", () => {
    expect(parseMajor("1,200")).toBe(120000);
    expect(parseMajor("1200.5")).toBe(120050);
    expect(parseMajor("-3")).toBeNull();
    expect(parseMajor("abc")).toBeNull();
    // Prices are Postgres integers in minor units: 9,999,999.99 is the most one field takes.
    expect(parseMajor("9,999,999.99")).toBe(999_999_999);
    expect(parseMajor("10000000")).toBeNull();
    expect(toMajor(120000)).toBe("1200");
    expect(toMajor(120050)).toBe("1200.50");
    expect(formatMoney(120000, "BDT")).toContain("1,200");
    expect(formatMoney(120000, "BDT")).not.toContain(".00");
  });
});

describe("shop urls", () => {
  it("recognises the shop host and strips the prefix there", () => {
    expect(isShopHost("shop.shakilxvs.com")).toBe(true);
    expect(isShopHost("shop.localhost")).toBe(true);
    expect(isShopHost("shakilxvs.com")).toBe(false);
    expect(isShopHost("workshop.example.com")).toBe(false);
    expect(shopPath("/")).toBe("/shop");
    expect(shopPath("/cart")).toBe("/shop/cart");
    expect(stripShopPrefix("/shop")).toBe("/");
    expect(stripShopPrefix("/shop/orders/SX-1")).toBe("/orders/SX-1");
    expect(stripShopPrefix("/shopping")).toBe("/shopping");
  });
});

describe("private downloads", () => {
  it("signs a short-lived Cloudinary download URL", () => {
    const url = new URL(privateDownloadUrl({ cloud: "c", apiKey: "k", apiSecret: "s", publicId: "f/notes", resourceType: "image", format: "pdf", ttl: 600, now: 1_000_000 }));
    expect(url.pathname).toBe("/v1_1/c/image/download");
    expect(url.searchParams.get("type")).toBe("authenticated");
    expect(url.searchParams.get("expires_at")).toBe(String(1000 + 600));
    expect(url.searchParams.get("signature")).toMatch(/^[0-9a-f]{40}$/);
    expect(url.searchParams.get("api_secret")).toBeNull();
  });
});

describe("form schemas", () => {
  const product = { name: "Tee", slug: "", type: "physical", pricing: "paid", price: "1200", summary: "", description: "", variants: JSON.stringify([{ size: "M", colour: "", sku: "T-M", stock: "4" }]) };

  it("reads a product with variants in minor units", () => {
    const r = productSchema.safeParse(product);
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({ price: 120000, compareAt: null, variants: [{ size: "M", sku: "T-M", stock: 4 }] });
  });

  it("refuses paid products without a price, low compare-at prices and duplicate rows", () => {
    expect(productSchema.safeParse({ ...product, price: "" }).success).toBe(false);
    expect(productSchema.safeParse({ ...product, compareAt: "1000" }).success).toBe(false);
    const dup = JSON.stringify([
      { size: "M", colour: "", sku: "A", stock: "1" },
      { size: "m", colour: "", sku: "B", stock: "1" },
    ]);
    expect(productSchema.safeParse({ ...product, variants: dup }).success).toBe(false);
    expect(productSchema.safeParse({ ...product, variants: "[]" }).success).toBe(false);
  });

  it("makes free products cost nothing", () => {
    const r = productSchema.safeParse({ ...product, pricing: "free", price: "999" });
    expect(r.data).toMatchObject({ price: 0, compareAt: null });
  });

  it("validates delivery areas", () => {
    const zones = JSON.stringify([{ code: "dhaka", name: "Inside Dhaka", fee: "70", eta: "1–2 days", active: true }]);
    expect(shopSettingsSchema.safeParse({ currency: "BDT", lowStockAt: "3", codNote: "", zones }).data).toMatchObject({ zones: [{ fee: 7000 }] });
    expect(shopSettingsSchema.safeParse({ currency: "BDT", lowStockAt: "3", codNote: "", zones: "[]" }).success).toBe(false);
  });

  it("checks checkout and tracker input", () => {
    const ok = checkoutSchema.safeParse({ name: "A", phone: "01700 000000", email: "a@example.com", cart: JSON.stringify([{ variantId: crypto.randomUUID(), qty: 1 }]) });
    expect(ok.success).toBe(true);
    expect(checkoutSchema.safeParse({ name: "A", phone: "12", email: "a@example.com", cart: "[]" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ name: "A", phone: "01700000000", email: "a@example.com", cart: "{not json" }).success).toBe(false);
    expect(trackSchema.safeParse({ ref: "sx-abcdefgh", contact: "a@example.com" }).data?.ref).toBe("SX-ABCDEFGH");
    expect(trackSchema.safeParse({ ref: "SX-1", contact: "a@example.com" }).success).toBe(false);
  });
});
