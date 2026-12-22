import { count, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { DEFAULT_ZONES } from "./repo";
import { drops, productVariants, products, shippingZones, shopSettings } from "./schema";

/**
 * Shop seed: the settings row, the two default delivery areas (fees for the owner to confirm),
 * and one clearly labelled SAMPLE drop with three SAMPLE products. Samples show only while
 * "Show sample content" is on, and the shop itself starts switched off.
 */
export const SAMPLE_DROP = {
  slug: "sample-drop",
  name: "Sample drop",
  number: 0,
  releasedOn: "2026-12-22",
  story:
    "A sample drop so the shop has something to show while it is being set up. Replace it with the first real drop, then archive this one.\n\nEvery product here is a labelled sample.",
  status: "published" as const,
  sample: true,
  sortOrder: 1,
};

type SampleProduct = {
  slug: string;
  name: string;
  type: "physical" | "digital";
  pricing: "free" | "paid";
  price: number;
  compareAt: number | null;
  summary: string;
  description: string;
  weightGrams: number | null;
  variants: { size: string; colour: string; sku: string | null; stock: number | null }[];
};

const NOTE = "\n\nThis is a sample product. Replace it or archive it before the shop opens.";

export const SAMPLE_PRODUCTS: SampleProduct[] = [
  {
    slug: "sample-studio-tee",
    name: "Studio Tee",
    type: "physical",
    pricing: "paid",
    price: 120000,
    compareAt: null,
    summary: "Heavy cotton tee with the mark on the chest.",
    description: "Heavyweight cotton, boxy fit, printed in Dhaka.\n\n- 240 gsm cotton\n- Screen-printed mark\n- Wash cold, dry flat" + NOTE,
    weightGrams: 260,
    variants: [
      { size: "S", colour: "Ink", sku: "SAMPLE-TEE-S", stock: 12 },
      { size: "M", colour: "Ink", sku: "SAMPLE-TEE-M", stock: 3 },
      { size: "L", colour: "Ink", sku: "SAMPLE-TEE-L", stock: 8 },
      { size: "XL", colour: "Ink", sku: "SAMPLE-TEE-XL", stock: 0 },
    ],
  },
  {
    slug: "sample-everyday-runner",
    name: "Everyday Runner",
    type: "physical",
    pricing: "paid",
    price: 480000,
    compareAt: 550000,
    summary: "A light everyday shoe in paper white.",
    description: "Knit upper, soft sole, made for long city days." + NOTE,
    weightGrams: 700,
    variants: [
      { size: "41", colour: "Paper", sku: "SAMPLE-RUN-41", stock: 4 },
      { size: "42", colour: "Paper", sku: "SAMPLE-RUN-42", stock: 6 },
      { size: "43", colour: "Paper", sku: "SAMPLE-RUN-43", stock: 2 },
    ],
  },
  {
    slug: "sample-field-notes-pdf",
    name: "Field Notes PDF",
    type: "digital",
    pricing: "free",
    price: 0,
    compareAt: null,
    summary: "A short PDF guide, free to download.",
    description: "A free PDF delivered by email with a download link that works for 7 days." + NOTE,
    weightGrams: null,
    variants: [{ size: "", colour: "", sku: null, stock: null }],
  },
];

export async function seedShop(db: Db, opts: { force?: boolean } = {}) {
  await db.insert(shopSettings).values({ id: 1 }).onConflictDoNothing();
  const [z] = await db.select({ n: count() }).from(shippingZones);
  if (Number(z?.n ?? 0) === 0) await db.insert(shippingZones).values(DEFAULT_ZONES).onConflictDoNothing();

  const dropInsert = db.insert(drops).values(SAMPLE_DROP);
  await (opts.force ? dropInsert.onConflictDoUpdate({ target: drops.slug, set: SAMPLE_DROP }) : dropInsert.onConflictDoNothing());
  const [drop] = await db.select({ id: drops.id }).from(drops).where(eq(drops.slug, SAMPLE_DROP.slug)).limit(1);

  let inserted = 0;
  for (const [i, p] of SAMPLE_PRODUCTS.entries()) {
    const { variants, ...row } = p;
    const values = { ...row, dropId: drop?.id ?? null, status: "published" as const, sample: true, sortOrder: i + 1, publishedAt: new Date() };
    const ins = db.insert(products).values(values);
    const res = await (opts.force ? ins.onConflictDoUpdate({ target: products.slug, set: values }) : ins.onConflictDoNothing()).returning({ id: products.id });
    if (res.length) inserted++;
    const [prod] = await db.select({ id: products.id }).from(products).where(eq(products.slug, p.slug)).limit(1);
    if (!prod) continue;
    const existing = await db.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.productId, prod.id)).limit(1);
    if (existing.length && !opts.force) continue;
    if (existing.length) await db.delete(productVariants).where(inArray(productVariants.productId, [prod.id]));
    await db.insert(productVariants).values(variants.map((v, j) => ({ ...v, productId: prod.id, sortOrder: j + 1 })));
  }
  return { inserted, total: SAMPLE_PRODUCTS.length };
}
