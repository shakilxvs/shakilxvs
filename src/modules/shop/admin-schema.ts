import { z } from "zod";
import { checkbox, int, isoDate, json, required, richText, slug, str } from "@/modules/admin/form-data";
import { intentField, optionalId } from "@/modules/admin/publish";
import { seoShape, toSeo } from "@/modules/admin/seo-schema";
import { CURRENCIES, parseMajor } from "./money";
import { ORDER_STATUSES, PRICINGS, PRODUCT_TYPES } from "./schema";

/** Admin form schemas for the shop. Only fields named here are read: no mass assignment. */

const money = (label: string) =>
  z
    .string()
    .trim()
    .default("")
    .transform((s, ctx) => {
      if (s === "") return null;
      const v = parseMajor(s);
      if (v === null) {
        ctx.addIssue({ code: "custom", message: `Use a number for the ${label}, like 1200 or 1200.50.` });
        return z.NEVER;
      }
      return v;
    });

const image = z.object({
  path: z.string().trim().min(1).max(500),
  alt: z.string().trim().max(300).default(""),
  width: z.coerce.number().int().min(1).max(20000),
  height: z.coerce.number().int().min(1).max(20000),
});

const variant = z.object({
  id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  size: z.string().trim().max(40).default(""),
  colour: z.string().trim().max(40).default(""),
  sku: z.string().trim().max(64).default(""),
  /** "" = unlimited (not tracked). */
  stock: z.union([z.literal(""), z.null(), z.coerce.number().int().min(0).max(1_000_000)]).transform((v) => (v === "" || v === null ? null : v)),
});

const file = z.object({
  id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  publicId: z.string().trim().min(1).max(300).regex(/^[\w\-./ ]+$/, { error: "Use the file's Cloudinary public ID." }),
  resourceType: z.enum(["image", "video", "raw"]).default("raw"),
  format: z.string().trim().max(10).regex(/^[a-z0-9]*$/i).default(""),
  bytes: z.coerce.number().int().min(0).nullable().optional(),
  filename: z.string().trim().min(1, { error: "Name each file." }).max(120),
});

export const productSchema = z
  .object({
    id: optionalId,
    intent: intentField,
    name: required("a name", 120),
    slug,
    type: z.enum(PRODUCT_TYPES),
    pricing: z.enum(PRICINGS),
    price: money("price"),
    compareAt: money("compare-at price"),
    dropId: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    summary: str(160),
    description: richText("the description", 20000),
    media: json(z.array(image).max(12).nullable().transform((a) => a ?? [])),
    weightGrams: z
      .string()
      .trim()
      .default("")
      .refine((s) => s === "" || /^\d{1,6}$/.test(s), { error: "Use grams, like 220." })
      .transform((s) => (s === "" ? null : Number(s))),
    variants: json(z.array(variant).max(40).nullable().transform((a) => a ?? [])),
    files: json(z.array(file).max(10).nullable().transform((a) => a ?? [])),
    ...seoShape,
  })
  .superRefine((v, ctx) => {
    if (v.pricing === "paid" && !v.price) ctx.addIssue({ code: "custom", path: ["price"], message: "Add a price above zero, or make it free." });
    if (v.compareAt !== null && v.price !== null && v.compareAt <= v.price)
      ctx.addIssue({ code: "custom", path: ["compareAt"], message: "The compare-at price must be higher than the price." });
    if (v.type === "physical" && v.variants.length === 0)
      ctx.addIssue({ code: "custom", path: ["variants"], message: "Add at least one row. Leave size and colour empty if there is only one kind." });
    const skus = v.variants.map((x) => x.sku).filter(Boolean);
    if (new Set(skus).size !== skus.length) ctx.addIssue({ code: "custom", path: ["variants"], message: "Each SKU can be used once." });
    const combos = v.variants.map((x) => `${x.size.toLowerCase()}|${x.colour.toLowerCase()}`);
    if (new Set(combos).size !== combos.length) ctx.addIssue({ code: "custom", path: ["variants"], message: "Two rows have the same size and colour." });
  })
  .transform(({ seoTitle, seoDescription, seoImage, seoNoindex, ...v }) => ({
    ...v,
    seo: toSeo({ seoTitle, seoDescription, seoImage, seoNoindex }),
    price: v.pricing === "free" ? 0 : (v.price ?? 0),
    compareAt: v.pricing === "free" ? null : v.compareAt,
  }));

export const dropSchema = z.object({
  id: optionalId,
  intent: intentField,
  name: required("a name", 80),
  slug,
  number: int(0, 999).default(1),
  releasedOn: isoDate,
  story: str(8000),
});

export const shopSwitchSchema = z.object({ enabled: checkbox });

const zone = z.object({
  code: z.string().trim().min(1).max(40).regex(/^[a-z0-9-]+$/, { error: "Codes use lowercase letters, numbers and dashes." }),
  name: z.string().trim().min(1, { error: "Name each delivery area." }).max(60),
  fee: z.union([z.number(), z.string()]).transform((s, ctx) => {
    const v = parseMajor(String(s));
    if (v === null) {
      ctx.addIssue({ code: "custom", message: "Use a number for each delivery fee." });
      return z.NEVER;
    }
    return v;
  }),
  eta: z.string().trim().max(40).default(""),
  active: z.boolean().default(true),
});

export const shopSettingsSchema = z.object({
  currency: z.enum(CURRENCIES),
  lowStockAt: int(0, 1000).default(3),
  codNote: str(200),
  zones: json(
    z
      .array(zone)
      .min(1, { error: "Keep at least one delivery area." })
      .max(12)
      .refine((zs) => new Set(zs.map((z) => z.code)).size === zs.length, { error: "Each delivery area needs its own code." }),
  ),
});

export const ORDER_INTENTS = [...ORDER_STATUSES, "paid", "note"] as const;

export const orderUpdateSchema = z.object({
  id: z.uuid(),
  intent: z.enum(ORDER_INTENTS),
  /** Only the note form sends it; status buttons post none. */
  note: str(1000).default(""),
  /** Note visible on the buyer's tracker (default internal). */
  public: checkbox,
});
