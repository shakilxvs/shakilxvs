import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { normalizeCloudUrl } from "@/lib/cloudinary-cloud";
import { settings, siteSettings } from "@/lib/db/schema";
import { DEFAULT_PAYMENT_METHODS, isAllowedImage, MAX_METHODS, paymentMethodsSchema, type PaymentMethodConfig } from "./methods";
import { payIconPath } from "./pay-icons";

/*
 * One-time import of the payment methods shown on the legacy shakilxvs.com/pay page.
 *
 * The values (account numbers, wallet addresses, receiver contact details) are read at build
 * time from the legacy Firestore through its public REST API: the same documents the old /pay
 * page read in every visitor's browser (rules: `allow read: if true`). Nothing is written to
 * Firestore, and none of the values live in this repository, which is public.
 *
 * Idempotent: a `settings` row (MARKER) records the import. Once it exists the step does nothing,
 * so methods the owner later edits, archives or deletes are never brought back. If Firestore
 * can't be reached the marker is not written and the next build tries again.
 */

export const LEGACY_PAYMENT_MARKER = "import:legacy-payment-methods";
const PROJECT = process.env.LEGACY_FIREBASE_PROJECT_ID || "shakilxvs-portfolio";

type Obj = Record<string, unknown>;
export type LegacyPaymentData = {
  banks: Obj | null;
  wallets: Obj | null;
  links: Obj | null;
  texts: Obj | null;
  logos: Obj | null;
  crypto: Obj[];
  methods: Obj[];
};

// ---------------------------------------------------------------- reading (Firestore REST)

type RestValue = Record<string, unknown>;
function restValue(x: RestValue): unknown {
  if ("stringValue" in x) return x.stringValue;
  if ("integerValue" in x) return Number(x.integerValue);
  if ("doubleValue" in x) return x.doubleValue;
  if ("booleanValue" in x) return x.booleanValue;
  if ("timestampValue" in x) return x.timestampValue;
  if ("arrayValue" in x) return ((x.arrayValue as { values?: RestValue[] }).values ?? []).map(restValue);
  if ("mapValue" in x) return restFields((x.mapValue as { fields?: Record<string, RestValue> }).fields ?? {});
  return null;
}
const restFields = (f: Record<string, RestValue>): Obj => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, restValue(v)]));

/** Reads the public payment documents. Throws when Firestore can't be reached or answers with an error. */
export async function fetchLegacyPaymentData(fetchImpl: typeof fetch = fetch): Promise<LegacyPaymentData> {
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
  const get = async (path: string) => {
    const res = await fetchImpl(`${base}/${path}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Firestore ${path.split("?")[0]}: HTTP ${res.status}`);
    return (await res.json()) as {
      fields?: Record<string, RestValue>;
      documents?: { fields?: Record<string, RestValue> }[];
    };
  };
  const doc = async (name: string) => {
    const j = await get(`portfolio/${name}`);
    return j?.fields ? restFields(j.fields) : null;
  };
  const list = async (name: string) => ((await get(`${name}?pageSize=100`))?.documents ?? []).map((d) => restFields(d.fields ?? {}));
  const [banks, wallets, links, texts, logos, crypto, methods] = await Promise.all([
    doc("paymentBanks"),
    doc("paymentWallets"),
    doc("paymentLinks"),
    doc("paymentTexts"),
    doc("paymentLogos"),
    list("payment_crypto"),
    list("payment_methods"),
  ]);
  return { banks, wallets, links, texts, logos, crypto, methods };
}

// ---------------------------------------------------------------- mapping (pure)

const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/, "");

/** An image the new site may show: a Cloudinary URL (old cloud renamed) or nothing. */
function image(u: unknown): string | undefined {
  const url = normalizeCloudUrl(str(u));
  return url && isAllowedImage(url) ? url : undefined;
}

/** The logo the old page showed for a label, from any of its logo rows (first match wins). */
function logoFor(logos: Obj | null, ...labels: string[]): string | undefined {
  const rows = Object.values(obj(logos)).flatMap(arr);
  for (const want of labels) {
    const hit = rows.find((l) => l.active !== false && str(l.label).toLowerCase() === want.toLowerCase());
    const url = hit && image(hit.logoUrl);
    if (url) return url;
  }
  return undefined;
}

/** Field labels and order exactly as the old page's BankDetails showed them. */
const BANK_INFO: [string, string][] = [
  ["bankName", "Bank name"],
  ["accountNumber", "Account number"],
  ["accountType", "Account type"],
  ["iban", "IBAN"],
  ["branchName", "Branch name"],
  ["routingNumber", "Routing number"],
  ["swiftCode", "SWIFT / BIC"],
  ["currency", "Currency"],
  ["branchAddress", "Branch address"],
  ["bankCity", "City"],
  ["bankDistrict", "District"],
  ["bankState", "State / province"],
  ["bankPostalCode", "Postal / ZIP"],
  ["bankCountry", "Country"],
];
const RECEIVER_INFO: [string, string][] = [
  ["accountName", "Receiver's full name"],
  ["receiverEmail", "Email"],
  ["receiverPhone", "Phone"],
  ["receiverDob", "Date of birth"],
  ["receiverNationality", "Nationality"],
  ["receiverIdType", "ID type"],
  ["receiverIdNumber", "ID number"],
  ["address", "Street address"],
  ["city", "City"],
  ["district", "District"],
  ["state", "State / province"],
  ["postalCode", "Postal / ZIP"],
  ["country", "Country"],
];

function bankFields(b: Obj): PaymentMethodConfig["fields"] {
  const group = (title: string, keys: [string, string][], custom: unknown) => {
    const rows = [...keys.map(([k, label]) => ({ label, value: str(b[k]) })), ...arr(custom).map((f) => ({ label: str(f.label), value: str(f.value) }))].filter(
      (f) => f.label && f.value,
    );
    return rows.map((f, i) => (i === 0 ? { ...f, group: title } : f));
  };
  return [...group("Bank info", BANK_INFO, b.customFields), ...group("Receiver's info", RECEIVER_INFO, b.receiverCustomFields)];
}

/** Built-in icon for a crypto network label ("USDT TRC20" → tether), like the old page's guess. */
const CRYPTO_ICONS: Record<string, string> = {
  btc: "bitcoin",
  bitcoin: "bitcoin",
  usdt: "tether",
  tether: "tether",
  eth: "ethereum",
  ethereum: "ethereum",
  bnb: "bnbchain",
  binance: "bnbchain",
  bsc: "bnbchain",
  sol: "solana",
  solana: "solana",
  matic: "polygon",
  polygon: "polygon",
  ltc: "litecoin",
  litecoin: "litecoin",
  xrp: "xrp",
  ripple: "xrp",
  doge: "dogecoin",
  dogecoin: "dogecoin",
};
function cryptoIcon(network: string): string | undefined {
  for (const w of network.toLowerCase().split(/[\s/_-]+/)) if (CRYPTO_ICONS[w]) return payIconPath(CRYPTO_ICONS[w]);
  return undefined;
}

const PLATFORMS: { key: string; label: string; icon: string; tx: string }[] = [
  {
    key: "paypal",
    label: "PayPal",
    icon: "paypal",
    tx: "PayPal transaction ID",
  },
  {
    key: "payoneer",
    label: "Payoneer",
    icon: "payoneer",
    tx: "Payoneer transaction ID",
  },
  {
    key: "stripe",
    label: "Stripe",
    icon: "stripe",
    tx: "Stripe receipt number",
  },
  { key: "wise", label: "Wise", icon: "wise", tx: "Wise transfer ID" },
];

const opt = <T extends object>(m: T) => Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)) as T;

/**
 * The methods the legacy /pay page showed, in its order: remittance (BDT account), international
 * wire (USD account), bKash, Nagad, global platforms that had a link or handle, then active crypto
 * wallets by their order. Sections the old page hid (no details) are left out, as it did.
 */
export function legacyPaymentMethods(d: LegacyPaymentData): PaymentMethodConfig[] {
  const out: PaymentMethodConfig[] = [];
  const texts = obj(d.texts);
  const banks = obj(d.banks);

  const bdt = obj(banks.bdt);
  const bdtFields = bankFields(bdt);
  if (bdtFields.length) {
    out.push(
      opt({
        key: "remittance",
        label: str(texts.remittanceTitle) || "Remittance transfer",
        currencies: ["BDT", "USD"],
        enabled: true,
        steps: [
          "Send with your bank or a remittance service (Western Union, Remitly, Ria, WorldRemit, MoneyGram, TapTap Send).",
          "Use the bank and receiver details below.",
          "Add {ref} as the reference or message.",
          "Keep the receipt with its tracking number.",
        ],
        fields: bdtFields,
        note: [str(bdt.notes), str(texts.remittanceNote)].filter(Boolean).join(" "),
        txLabel: "Tracking number (MTCN) or bank reference",
        warning: "",
        logoUrl: logoFor(d.logos, "Western Union", "Bank"),
      }),
    );
  }

  const usd = obj(banks.usd);
  const usdFields = bankFields(usd);
  if (usdFields.length) {
    out.push(
      opt({
        key: "wire",
        label: str(texts.wireTitle) || "International wire",
        currencies: ["USD"],
        enabled: true,
        steps: ["Start a wire (SWIFT) or ACH transfer in {currency}.", "Use the bank and receiver details below.", "Add {ref} as the reference.", "Keep the confirmation."],
        fields: usdFields,
        note: str(usd.notes),
        txLabel: "Bank reference",
        warning: "",
        logoUrl: logoFor(d.logos, "Wire", "Swift", "Bank"),
      }),
    );
  }

  const wallets = obj(d.wallets);
  for (const w of [
    { key: "bkash", label: "bKash" },
    { key: "nagad", label: "Nagad" },
  ]) {
    const number = str(obj(wallets[w.key]).number);
    if (!number) continue;
    out.push(
      opt({
        key: w.key,
        label: w.label,
        currencies: ["BDT"],
        enabled: true,
        steps: [`Open ${w.label} and choose Send Money.`, "Send {amount} to the number below.", "Type {ref} as the reference.", "Confirm with your PIN, on your own phone only."],
        fields: [{ label: `${w.label} number`, value: number }],
        note: str(texts.walletSubtitle) || "Bangladesh · instant transfer",
        txLabel: `${w.label} transaction ID`,
        warning: "",
        logoUrl: logoFor(d.logos, w.label),
      }),
    );
  }

  const links = obj(d.links);
  for (const p of PLATFORMS) {
    const raw = links[p.key];
    const v = typeof raw === "string" ? { link: raw } : obj(raw);
    const link = str(v.link);
    const handle = str(v.paymentHandle);
    if (!link && !handle) continue;
    out.push(
      opt({
        key: p.key,
        label: p.label,
        currencies: ["USD"],
        enabled: true,
        steps: link
          ? ["Open the pay link.", "Pay {amount}.", "Add {ref} as the note.", "Keep the receipt."]
          : [`Send {amount} with ${p.label} to the account below.`, "Add {ref} as the note.", "Keep the receipt."],
        fields: handle ? [{ label: `${p.label} account`, value: handle }] : [],
        note: str(v.instructions),
        txLabel: p.tx,
        warning: "",
        logoUrl: payIconPath(p.icon),
        link: /^https:\/\//.test(link) ? link : undefined,
      }),
    );
  }

  // Legacy "payment_methods": name + pay link + logo (the old admin's generic list).
  for (const m of d.methods) {
    const name = str(m.name);
    const link = str(m.payLink);
    if (!name || m.visible === false || !/^https:\/\//.test(link)) continue;
    out.push(
      opt({
        key: slug(name) || "method",
        label: name.slice(0, 40),
        currencies: ["USD"],
        enabled: true,
        steps: ["Open the pay link.", "Pay {amount}.", "Add {ref} as the note.", "Keep the receipt."],
        fields: [],
        note: "",
        txLabel: "Transaction ID",
        warning: "",
        logoUrl: image(m.logoUrl),
        link,
      }),
    );
  }

  const crypto = d.crypto.filter((c) => c.active !== false && str(c.address) && str(c.network)).sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
  for (const c of crypto) {
    const network = str(c.network);
    out.push(
      opt({
        key: slug(network) || "crypto",
        label: network.slice(0, 40),
        currencies: ["USD"],
        enabled: true,
        steps: ["Send the {currency} amount to the wallet address below.", `Pick the ${network} network in your wallet or exchange.`, "Keep the transaction hash."],
        fields: [
          { label: "Wallet address", value: str(c.address) },
          { label: "Network", value: network },
        ],
        note: "Network fees are paid by the sender.",
        txLabel: "Transaction hash",
        warning: `Send only on the ${network} network. Funds sent on another network are lost.`,
        logoUrl: image(c.iconUrl) ?? cryptoIcon(network),
        qrUrl: image(c.qrImageUrl),
      }),
    );
  }

  // Keys must be unique; a clash gets a numbered suffix.
  const seen = new Set<string>();
  for (const m of out) {
    let k = m.key;
    for (let i = 2; seen.has(k); i++) k = `${m.key.slice(0, 27)}-${i}`;
    m.key = k;
    seen.add(k);
  }
  return out;
}

// ---------------------------------------------------------------- applying (idempotent)

/** Key order doesn't count: jsonb stores object keys in its own order. */
const canon = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(canon)
    : v && typeof v === "object"
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, canon((v as Obj)[k])]),
        )
      : v;
const sameJson = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

/**
 * Merges legacy methods into the stored list: the owner's own methods stay as they are (and win
 * on a key clash); built-in placeholder defaults nobody edited are dropped, since the real
 * details replace them.
 */
export function mergeLegacyMethods(stored: PaymentMethodConfig[] | null, legacy: PaymentMethodConfig[]): PaymentMethodConfig[] {
  const kept = (stored ?? []).filter((m) => !DEFAULT_PAYMENT_METHODS.some((d) => sameJson(d, m)));
  const keys = new Set(kept.map((m) => m.key));
  return [...kept, ...legacy.filter((m) => !keys.has(m.key))].slice(0, MAX_METHODS);
}

export type LegacyPaymentImport = { status: "done-before" } | { status: "imported"; added: number; kept: number } | { status: "unreachable"; reason: string };

export async function importLegacyPaymentMethods(db: Db, opts: { fetch?: typeof fetch } = {}): Promise<LegacyPaymentImport> {
  const [mark] = await db.select({ key: settings.key }).from(settings).where(eq(settings.key, LEGACY_PAYMENT_MARKER)).limit(1);
  if (mark) return { status: "done-before" };
  let data: LegacyPaymentData;
  try {
    data = await fetchLegacyPaymentData(opts.fetch);
  } catch (err) {
    return {
      status: "unreachable",
      reason: err instanceof Error ? err.message : String(err),
    };
  }
  // Validated like an admin save, so imported data meets the same rules.
  const legacy = paymentMethodsSchema.parse(legacyPaymentMethods(data));
  return db.transaction(async (tx) => {
    const [row] = await tx.select({ m: siteSettings.paymentMethods }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
    const stored = row?.m ?? null;
    const merged = mergeLegacyMethods(stored, legacy);
    await tx
      .insert(siteSettings)
      .values({ id: 1, paymentMethods: merged })
      .onConflictDoUpdate({
        target: siteSettings.id,
        set: { paymentMethods: merged },
      });
    const added = merged.filter((m) => legacy.includes(m)).map((m) => m.key);
    await tx.insert(settings).values({
      key: LEGACY_PAYMENT_MARKER,
      value: { at: new Date().toISOString(), added },
    });
    return {
      status: "imported" as const,
      added: added.length,
      kept: merged.length - added.length,
    };
  });
}
