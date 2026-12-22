import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { settings, siteSettings } from "@/lib/db/schema";
import { importLegacyPaymentMethods, LEGACY_PAYMENT_MARKER, legacyPaymentMethods, mergeLegacyMethods, type LegacyPaymentData } from "@/modules/payments/legacy-methods";
import { DEFAULT_PAYMENT_METHODS, fieldsToText, isShown, methodsFor, paymentMethodsSchema, textToFields, type PaymentMethodConfig } from "@/modules/payments/methods";
import { paymentPageMethods } from "@/modules/payments/payment-page";

// Made-up values in the legacy shapes (paymentBanks, paymentWallets, paymentLinks, payment_crypto).
const LOGO = (n: string) => `https://res.cloudinary.com/dot2ulzin/image/upload/v1/portfolio/pay/${n}.png`;
const BANK = {
  bankName: "EXAMPLE BANK",
  accountNumber: "0000111122223",
  routingNumber: "123456789",
  swiftCode: "EXAMPLEXX",
  branchName: "MAIN",
  bankCountry: "BANGLADESH",
  routing: "IGNORED-NOT-SHOWN",
  accountName: "TEST PAYEE",
  receiverEmail: "payee@example.com",
  city: "DHAKA",
  notes: "Converted to BDT on arrival.",
  customFields: [
    { label: "Branch code", value: "042" },
    { label: "", value: "skip" },
  ],
};
const LEGACY: LegacyPaymentData = {
  banks: {
    bdt: BANK,
    usd: {
      ...BANK,
      accountNumber: "9999888877776",
      notes: "ACH / Wire / SWIFT accepted",
    },
  },
  wallets: { bkash: { number: "01700000000" }, nagad: { number: "" } },
  links: {
    paypal: { link: "", paymentHandle: "", instructions: "" },
    wise: {
      link: "https://wise.com/pay/me/example",
      paymentHandle: "",
      instructions: "Use Wise.",
    },
  },
  texts: { remittanceNote: " " },
  logos: {
    walletLogos: [{ label: "bKash", logoUrl: LOGO("bkash"), active: true }],
    remittanceLogos: [{ label: "Western Union", logoUrl: LOGO("wu"), active: true }],
    wireLogos: [
      {
        label: "Wire",
        logoUrl: "https://cdn.example.com/wire.png",
        active: true,
      },
      { label: "Bank", logoUrl: LOGO("bank"), active: true },
    ],
  },
  crypto: [
    {
      network: "ETH BEP20",
      address: "0xabc",
      order: "2",
      active: true,
      iconUrl: "",
      qrImageUrl: LOGO("qr-eth"),
    },
    {
      network: "USDT TRC20",
      address: "Tabc",
      order: "0",
      active: true,
      iconUrl: "",
      qrImageUrl: "",
    },
    { network: "OLD COIN", address: "x", order: "1", active: false },
  ],
  methods: [{ name: "", payLink: "", visible: true }],
};

describe("legacyPaymentMethods (old /pay page → methods)", () => {
  const list = legacyPaymentMethods(LEGACY);

  it("keeps the old page's sections and order, leaving out empty ones", () => {
    expect(list.map((m) => m.key)).toEqual(["remittance", "wire", "bkash", "wise", "usdt-trc20", "eth-bep20"]);
    expect(list.every((m) => m.enabled && !m.archived)).toBe(true);
  });

  it("shows bank details as the old page did: grouped, its labels, no unshown fields", () => {
    const r = list.find((m) => m.key === "remittance")!;
    expect(r.currencies).toEqual(["BDT", "USD"]);
    expect(r.fields[0]).toEqual({
      label: "Bank name",
      value: "EXAMPLE BANK",
      group: "Bank info",
    });
    expect(r.fields.find((f) => f.label === "Receiver's full name")).toEqual({
      label: "Receiver's full name",
      value: "TEST PAYEE",
      group: "Receiver's info",
    });
    expect(r.fields.filter((f) => f.group).map((f) => f.group)).toEqual(["Bank info", "Receiver's info"]);
    expect(r.fields.some((f) => f.label === "Branch code")).toBe(true);
    expect(JSON.stringify(r)).not.toContain("IGNORED-NOT-SHOWN");
    expect(JSON.stringify(r)).not.toContain("skip");
    expect(r.note).toBe("Converted to BDT on arrival.");
    expect(list.find((m) => m.key === "wire")!.fields.find((f) => f.label === "Account number")!.value).toBe("9999888877776");
  });

  it("moves logos and QR codes to the current Cloudinary cloud and drops images the CSP would block", () => {
    const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "shakilxvs";
    expect(list.find((m) => m.key === "bkash")!.logoUrl).toBe(`https://res.cloudinary.com/${cloud}/image/upload/v1/portfolio/pay/bkash.png`);
    expect(list.find((m) => m.key === "remittance")!.logoUrl).toContain("/portfolio/pay/wu.png");
    // Wire's first logo is on another host: skipped for the next label that has a usable one.
    expect(list.find((m) => m.key === "wire")!.logoUrl).toContain("/portfolio/pay/bank.png");
    const eth = list.find((m) => m.key === "eth-bep20")!;
    expect(eth.qrUrl).toContain(`/${cloud}/image/upload/v1/portfolio/pay/qr-eth.png`);
    expect(eth.logoUrl).toBe("/pay-icons/ethereum.svg");
    expect(list.find((m) => m.key === "usdt-trc20")!.logoUrl).toBe("/pay-icons/tether.svg");
    expect(eth.warning).toMatch(/only on the ETH BEP20 network/);
  });

  it("turns a platform link into a pay link", () => {
    const wise = list.find((m) => m.key === "wise")!;
    expect(wise.link).toBe("https://wise.com/pay/me/example");
    expect(wise.note).toBe("Use Wise.");
  });

  it("passes the same validation as an admin save, unchanged", () => {
    expect(paymentMethodsSchema.parse(list)).toEqual(list);
  });
});

describe("mergeLegacyMethods", () => {
  const legacy = legacyPaymentMethods(LEGACY);
  it("replaces untouched placeholder defaults", () => {
    expect(mergeLegacyMethods(null, legacy)).toEqual(legacy);
    expect(mergeLegacyMethods(DEFAULT_PAYMENT_METHODS, legacy)).toEqual(legacy);
  });
  it("keeps the owner's own methods first, and theirs win on a key clash", () => {
    const own: PaymentMethodConfig = {
      ...DEFAULT_PAYMENT_METHODS[3]!,
      fields: [{ label: "bKash number", value: "owner's" }],
    };
    const merged = mergeLegacyMethods([own, ...DEFAULT_PAYMENT_METHODS.slice(0, 2)], legacy);
    expect(merged[0]).toEqual(own);
    expect(merged.filter((m) => m.key === "bkash")).toHaveLength(1);
    expect(merged.some((m) => m.key === "bank")).toBe(false);
  });
});

describe("methods: visibility, schema and the details text", () => {
  const base = DEFAULT_PAYMENT_METHODS[0]!;
  it("hidden and archived methods reach no payer", () => {
    const list: PaymentMethodConfig[] = [
      { ...base, key: "a" },
      { ...base, key: "b", enabled: false },
      { ...base, key: "c", archived: true },
    ];
    expect(list.filter(isShown).map((m) => m.key)).toEqual(["a"]);
    expect(methodsFor(list, "USD").map((m) => m.key)).toEqual(["a"]);
    expect(paymentPageMethods(list, { ref: "r", amount: "x" }).methods.map((m) => m.key)).toEqual(["a"]);
  });

  it("passes logo, QR and pay link through to payers", () => {
    const m = {
      ...base,
      logoUrl: "/pay-icons/wise.svg",
      qrUrl: "https://res.cloudinary.com/shakilxvs/image/upload/q.png",
      link: "https://example.com/pay",
    };
    const [shown] = paymentPageMethods([m], { ref: "r", amount: "x" }).methods;
    expect(shown).toMatchObject({
      logoUrl: m.logoUrl,
      qrUrl: m.qrUrl,
      link: m.link,
    });
  });

  it("accepts Cloudinary and built-in images and https links only", () => {
    const ok = paymentMethodsSchema.safeParse([
      {
        ...base,
        logoUrl: "/pay-icons/bitcoin.svg",
        qrUrl: "https://res.cloudinary.com/x/image/upload/v1/q.png",
        link: "https://paypal.me/x",
      },
    ]);
    expect(ok.success).toBe(true);
    for (const bad of [{ logoUrl: "https://evil.example/x.png" }, { qrUrl: "/pay-icons/../x.svg" }, { link: "http://paypal.me/x" }, { link: "javascript:alert(1)" }]) {
      expect(paymentMethodsSchema.safeParse([{ ...base, ...bad }]).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("stores no empty optional keys", () => {
    const [m] = paymentMethodsSchema.parse([{ ...base, logoUrl: "", qrUrl: "", link: "", archived: false }]);
    expect(Object.keys(m!)).not.toEqual(expect.arrayContaining(["logoUrl"]));
    expect(m).not.toHaveProperty("archived");
  });

  it("reads and writes grouped details as text", () => {
    const fields = [
      { label: "Bank name", value: "X", group: "Bank info" },
      { label: "Account", value: "1: 2" },
      { label: "Name", value: "Y", group: "Receiver's info" },
    ];
    const text = fieldsToText(fields);
    expect(text).toBe("# Bank info\nBank name: X\nAccount: 1: 2\n# Receiver's info\nName: Y");
    expect(textToFields(text)).toEqual(fields);
    expect(textToFields("  \nNo colon\n#   Spaced  \nA: b")).toEqual([
      { label: "No colon", value: "" },
      { label: "A", value: "b", group: "Spaced" },
    ]);
  });
});

// ---------------------------------------------------------------- the build step, on PGlite

type RestValue = Record<string, unknown>;
const rest = (v: unknown): RestValue => {
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return { integerValue: String(v) };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(rest) } };
  if (v && typeof v === "object")
    return {
      mapValue: {
        fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rest(x)])),
      },
    };
  return { nullValue: null };
};
const fields = (o: object) => (rest(o).mapValue as { fields: unknown }).fields;

function fakeFirestore(data: LegacyPaymentData, opts: { down?: boolean } = {}) {
  const calls: string[] = [];
  const doc = (o: object | null) => (o ? Response.json({ fields: fields(o) }) : new Response("{}", { status: 404 }));
  const impl = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    if (opts.down) return new Response("unavailable", { status: 503 });
    const path = url.split("/documents/")[1] ?? "";
    if (path === "portfolio/paymentBanks") return doc(data.banks);
    if (path === "portfolio/paymentWallets") return doc(data.wallets);
    if (path === "portfolio/paymentLinks") return doc(data.links);
    if (path === "portfolio/paymentTexts") return doc(data.texts);
    if (path === "portfolio/paymentLogos") return doc(data.logos);
    if (path.startsWith("payment_crypto"))
      return Response.json({
        documents: data.crypto.map((c, i) => ({
          name: `x/payment_crypto/c${i}`,
          fields: fields(c),
        })),
      });
    if (path.startsWith("payment_methods"))
      return Response.json({
        documents: data.methods.map((c, i) => ({
          name: `x/payment_methods/m${i}`,
          fields: fields(c),
        })),
      });
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  return { impl, calls };
}

describe("importLegacyPaymentMethods (build step)", () => {
  let db: Db;
  beforeEach(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    db = pg.db;
  });
  const stored = async () => (await db.select({ m: siteSettings.paymentMethods }).from(siteSettings).where(eq(siteSettings.id, 1)))[0]?.m ?? null;

  it("imports once, reading only (GET) from Firestore, then never again", async () => {
    const fs = fakeFirestore(LEGACY);
    const first = await importLegacyPaymentMethods(db, { fetch: fs.impl });
    expect(first).toEqual({ status: "imported", added: 6, kept: 0 });
    expect(fs.calls.every((u) => u.startsWith("https://firestore.googleapis.com/v1/projects/"))).toBe(true);
    expect((await stored())!.map((m) => m.key)).toEqual(["remittance", "wire", "bkash", "wise", "usdt-trc20", "eth-bep20"]);
    const [mark] = await db.select().from(settings).where(eq(settings.key, LEGACY_PAYMENT_MARKER));
    expect(mark?.value).toMatchObject({
      added: ["remittance", "wire", "bkash", "wise", "usdt-trc20", "eth-bep20"],
    });

    // The owner deletes one and archives another: a later build brings neither back.
    const edited = (await stored())!.filter((m) => m.key !== "wire").map((m) => (m.key === "bkash" ? { ...m, archived: true } : m));
    await db.update(siteSettings).set({ paymentMethods: edited }).where(eq(siteSettings.id, 1));
    const again = fakeFirestore(LEGACY);
    expect(await importLegacyPaymentMethods(db, { fetch: again.impl })).toEqual({ status: "done-before" });
    expect(again.calls).toHaveLength(0);
    expect(await stored()).toEqual(edited);
  });

  it("keeps the owner's saved methods and adds the legacy ones after them", async () => {
    const own: PaymentMethodConfig = {
      ...DEFAULT_PAYMENT_METHODS[0]!,
      key: "owner-bank",
      fields: [{ label: "Account", value: "owner" }],
    };
    const saved = [own, DEFAULT_PAYMENT_METHODS[1]!];
    await db
      .insert(siteSettings)
      .values({ id: 1, paymentMethods: saved })
      .onConflictDoUpdate({
        target: siteSettings.id,
        set: { paymentMethods: saved },
      });
    const r = await importLegacyPaymentMethods(db, {
      fetch: fakeFirestore(LEGACY).impl,
    });
    expect(r).toEqual({ status: "imported", added: 6, kept: 1 });
    expect((await stored())!.map((m) => m.key)).toEqual(["owner-bank", "remittance", "wire", "bkash", "wise", "usdt-trc20", "eth-bep20"]);
  });

  it("writes nothing when Firestore is unreachable, so the next build retries", async () => {
    const before = await stored();
    const r = await importLegacyPaymentMethods(db, {
      fetch: fakeFirestore(LEGACY, { down: true }).impl,
    });
    expect(r.status).toBe("unreachable");
    expect(await stored()).toEqual(before);
    expect(await db.select().from(settings).where(eq(settings.key, LEGACY_PAYMENT_MARKER))).toHaveLength(0);
    expect(
      (
        await importLegacyPaymentMethods(db, {
          fetch: fakeFirestore(LEGACY).impl,
        })
      ).status,
    ).toBe("imported");
  });
});
