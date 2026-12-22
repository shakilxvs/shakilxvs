"use server";

import { and, eq, inArray, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { siteSettings } from "@/lib/db/schema/content";
import { slugify } from "@/lib/markdown";
import { CONTENT_TAGS } from "@/modules/content/source";
import { requireAdmin } from "@/modules/admin/context";
import { formObject } from "@/modules/admin/form-data";
import { INTENT_MESSAGES, nextStatus } from "@/modules/admin/publish";
import { revalidateContent } from "@/modules/admin/revalidate";
import { getShowSamples } from "@/modules/settings/queries";
import { getStrings } from "@/modules/site/site-queries";
import { fail, isUniqueViolation, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { auditAdmin, changes, isTaken, moveRow, nextSortOrder } from "@/modules/admin/write";
import { dropSchema, orderUpdateSchema, productSchema, shopSettingsSchema, shopSwitchSchema } from "./admin-schema";
import { notifyDownloads, notifyStatus } from "./notify";
import { addOrderNote, markPaid, orderWithDetails, transitionOrder } from "./orders";
import { digitalAssets, drops, productVariants, products, shippingZones, shopSettings, type OrderStatus } from "./schema";
import { dbHasListedProducts } from "./repo";
import { STATUS_LABEL } from "./status";

/** The on/off switch. Off (or no published product) hides every shop link (footer, sitemap, llms.txt) and closes the shop. */
export async function setShopEnabled(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/shop");
  const parsed = shopSwitchSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { enabled } = parsed.data;
  const [before] = await ctx.db.select({ on: siteSettings.shopEnabled }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  await ctx.db
    .insert(siteSettings)
    .values({ id: 1, shopEnabled: enabled, updatedBy: ctx.actorId })
    .onConflictDoUpdate({ target: siteSettings.id, set: { shopEnabled: enabled, updatedBy: ctx.actorId, updatedAt: new Date() } });
  await auditAdmin(ctx, enabled ? "shop.open" : "shop.close", "shop", "1", { enabled: { from: before?.on ?? false, to: enabled } });
  revalidateContent(CONTENT_TAGS.settings, CONTENT_TAGS.shop);
  if (!enabled) return ok("The shop is closed. Its link is hidden everywhere.");
  // An open shop stays hidden from visitors until it has a published product (getShopVisible).
  return ok(
    (await dbHasListedProducts(ctx.db, { includeSamples: await getShowSamples() }))
      ? "The shop is open. Its link is in the footer."
      : "The shop is on, but stays hidden until you publish a product. Then its link shows in the footer.",
  );
}

export async function saveShopSettings(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/shop");
  const parsed = shopSettingsSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { zones, ...s } = parsed.data;
  const [before] = await ctx.db.select().from(shopSettings).where(eq(shopSettings.id, 1)).limit(1);
  await ctx.db.transaction(async (tx) => {
    await tx
      .insert(shopSettings)
      .values({ id: 1, ...s, updatedBy: ctx.actorId })
      .onConflictDoUpdate({ target: shopSettings.id, set: { ...s, updatedBy: ctx.actorId, updatedAt: new Date() } });
    for (const [i, z] of zones.entries()) {
      await tx
        .insert(shippingZones)
        .values({ ...z, sortOrder: i + 1 })
        .onConflictDoUpdate({ target: shippingZones.code, set: { name: z.name, fee: z.fee, eta: z.eta, active: z.active, sortOrder: i + 1 } });
    }
    // Areas removed from the list are switched off (orders keep their snapshot).
    await tx.update(shippingZones).set({ active: false }).where(notInArray(shippingZones.code, zones.map((z) => z.code)));
  });
  await auditAdmin(ctx, "shop.settings", "shop", "1", { ...changes(before ?? null, s), zones });
  revalidateContent(CONTENT_TAGS.shop);
  return ok("Shop settings saved.");
}

/** Create or update a product with its variants and private files. Audited and revalidated. */
/** Shop pages that share the /shop/<slug> space with products. */
const RESERVED_SLUGS = new Set(["cart", "checkout", "orders", "drops", "api"]);

export async function saveProduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/shop/products");
  const parsed = productSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, intent, variants, files, ...v } = parsed.data;

  const before = id ? (await ctx.db.select().from(products).where(eq(products.id, id)).limit(1))[0] : undefined;
  if (id && !before) return fail("This product no longer exists.");
  const finalSlug = v.slug || slugify(v.name);
  if (!finalSlug) return fail("Some fields need a look.", { slug: "Add a slug." });
  if (RESERVED_SLUGS.has(finalSlug)) return fail("Some fields need a look.", { slug: `“${finalSlug}” is a shop page. Pick another slug.` });
  if (await isTaken(ctx.db, products, products.slug, products.id, finalSlug, id)) {
    return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used by another product.` });
  }
  if (intent === "publish" && v.type === "digital" && files.length === 0) {
    return fail("Some fields need a look.", { files: "Attach the file buyers will download before publishing." });
  }

  const status = nextStatus(intent, before?.status);
  const values = {
    ...v,
    slug: finalSlug,
    dropId: v.dropId ?? null,
    weightGrams: v.type === "physical" ? v.weightGrams : null,
    status,
    updatedBy: ctx.actorId,
  };
  const publishedAt = status === "published" ? (before?.publishedAt ?? new Date()) : (before?.publishedAt ?? null);

  try {
    const rowId = await ctx.db.transaction(async (tx) => {
      let pid = id;
      if (before && id) await tx.update(products).set({ ...values, publishedAt }).where(eq(products.id, id));
      else {
        const sortOrder = await nextSortOrder(tx as never, products, products.sortOrder);
        const [row] = await tx.insert(products).values({ ...values, sortOrder, publishedAt }).returning({ id: products.id });
        pid = row.id;
      }
      const productId = pid!;

      // Variants: digital products keep exactly one unlimited row; physical ones mirror the editor.
      const rows = v.type === "digital" ? [{ id: undefined, size: "", colour: "", sku: "", stock: null }] : variants;
      const existing = await tx.select().from(productVariants).where(and(eq(productVariants.productId, productId), eq(productVariants.archived, false)));
      const keep: string[] = [];
      for (const [i, r] of rows.entries()) {
        const match = r.id ? existing.find((e) => e.id === r.id) : v.type === "digital" ? existing[0] : undefined;
        const data = { size: r.size, colour: r.colour, sku: r.sku || null, stock: r.stock, sortOrder: i + 1 };
        if (match) {
          await tx.update(productVariants).set(data).where(eq(productVariants.id, match.id));
          keep.push(match.id);
        } else {
          const [n] = await tx.insert(productVariants).values({ ...data, productId }).returning({ id: productVariants.id });
          keep.push(n.id);
        }
      }
      const drop = existing.filter((e) => !keep.includes(e.id)).map((e) => e.id);
      if (drop.length) await tx.update(productVariants).set({ archived: true, sku: null }).where(inArray(productVariants.id, drop));

      if (v.type === "digital") {
        const current = await tx.select().from(digitalAssets).where(and(eq(digitalAssets.productId, productId), eq(digitalAssets.archived, false)));
        const kept: string[] = [];
        for (const f of files) {
          const match = f.id ? current.find((c) => c.id === f.id) : current.find((c) => c.publicId === f.publicId);
          const data = { publicId: f.publicId, resourceType: f.resourceType, format: f.format, bytes: f.bytes ?? null, filename: f.filename };
          if (match) {
            await tx.update(digitalAssets).set(data).where(eq(digitalAssets.id, match.id));
            kept.push(match.id);
          } else {
            const [n] = await tx.insert(digitalAssets).values({ ...data, productId }).returning({ id: digitalAssets.id });
            kept.push(n.id);
          }
        }
        const gone = current.filter((c) => !kept.includes(c.id)).map((c) => c.id);
        if (gone.length) await tx.update(digitalAssets).set({ archived: true }).where(inArray(digitalAssets.id, gone));
      }
      return productId;
    });

    const action = before ? (intent === "save" ? "product.update" : `product.${intent}`) : "product.create";
    await auditAdmin(ctx, action, "product", rowId, { ...changes(before ?? null, values), variants: variants.length, files: files.length });
    if (status === "published" || before?.status === "published") revalidateContent(CONTENT_TAGS.shop);
    return ok(INTENT_MESSAGES[intent], before ? { id: rowId } : { id: rowId, redirectTo: `/admin/shop/products/${rowId}` });
  } catch (err) {
    if (isUniqueViolation(err)) {
      const msg = String((err as { cause?: { constraint?: string }; constraint?: string }).cause?.constraint ?? (err as { constraint?: string }).constraint ?? "");
      return msg.includes("sku")
        ? fail("Some fields need a look.", { variants: "That SKU is already used by another product." })
        : fail("Some fields need a look.", { slug: `“${finalSlug}” is already used.` });
    }
    throw err;
  }
}

export async function moveProduct(id: string, dir: "up" | "down"): Promise<void> {
  const ctx = await requireAdmin("/admin/shop/products");
  const parsed = z.object({ id: z.uuid(), dir: z.enum(["up", "down"]) }).safeParse({ id, dir });
  if (!parsed.success) return;
  if (await moveRow(ctx.db, products, { id: products.id, order: products.sortOrder }, parsed.data.id, parsed.data.dir)) {
    await auditAdmin(ctx, "product.reorder", "product", parsed.data.id, { dir: parsed.data.dir });
    revalidateContent(CONTENT_TAGS.shop);
  }
}

export async function saveDrop(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/shop/drops");
  const parsed = dropSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, intent, ...v } = parsed.data;
  const before = id ? (await ctx.db.select().from(drops).where(eq(drops.id, id)).limit(1))[0] : undefined;
  if (id && !before) return fail("This drop no longer exists.");
  const finalSlug = v.slug || slugify(v.name);
  if (!finalSlug) return fail("Some fields need a look.", { slug: "Add a slug." });
  if (await isTaken(ctx.db, drops, drops.slug, drops.id, finalSlug, id)) {
    return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used by another drop.` });
  }
  const status = nextStatus(intent, before?.status);
  const values = { ...v, slug: finalSlug, status, updatedBy: ctx.actorId };
  const publishedAt = status === "published" ? (before?.publishedAt ?? new Date()) : (before?.publishedAt ?? null);
  try {
    let rowId = id;
    if (before && id) await ctx.db.update(drops).set({ ...values, publishedAt }).where(eq(drops.id, id));
    else {
      const sortOrder = await nextSortOrder(ctx.db, drops, drops.sortOrder);
      const [row] = await ctx.db.insert(drops).values({ ...values, sortOrder, publishedAt }).returning({ id: drops.id });
      rowId = row.id;
    }
    const action = before ? (intent === "save" ? "drop.update" : `drop.${intent}`) : "drop.create";
    await auditAdmin(ctx, action, "drop", rowId!, changes(before ?? null, values));
    if (status === "published" || before?.status === "published") revalidateContent(CONTENT_TAGS.shop);
    return ok(INTENT_MESSAGES[intent], before ? { id: rowId } : { id: rowId, redirectTo: `/admin/shop/drops/${rowId}` });
  } catch (err) {
    if (isUniqueViolation(err)) return fail("Some fields need a look.", { slug: `“${finalSlug}” is already used.` });
    throw err;
  }
}

export async function moveDrop(id: string, dir: "up" | "down"): Promise<void> {
  const ctx = await requireAdmin("/admin/shop/drops");
  const parsed = z.object({ id: z.uuid(), dir: z.enum(["up", "down"]) }).safeParse({ id, dir });
  if (!parsed.success) return;
  if (await moveRow(ctx.db, drops, { id: drops.id, order: drops.sortOrder }, parsed.data.id, parsed.data.dir)) {
    await auditAdmin(ctx, "drop.reorder", "drop", parsed.data.id, { dir: parsed.data.dir });
    revalidateContent(CONTENT_TAGS.shop);
  }
}

/** Statuses that email the buyer. `granted` sends the download email instead. */
const EMAIL_ON: OrderStatus[] = ["confirmed", "packed", "shipped", "delivered", "cancelled", "returned"];

/**
 * One action for the order page: move the status, mark paid, or add a note. Stock moves on
 * confirm/cancel (see ./orders). The buyer is emailed after the response.
 */
export async function updateOrder(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireAdmin("/admin/shop/orders");
  const parsed = orderUpdateSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { id, intent, note } = parsed.data;
  const db = ctx.db;

  if (intent === "note") {
    if (!note) return fail("Write a note first.", { note: "Write a note first." });
    if (!(await addOrderNote(db, id, note, ctx.actorId, !parsed.data.public))) return fail("This order no longer exists.");
    await auditAdmin(ctx, "order.note", "order", id, { public: parsed.data.public });
    revalidatePath("/admin", "layout");
    return ok("Note added.");
  }

  const result = intent === "paid" ? await markPaid(db, id, ctx.actorId, await getStrings()) : await transitionOrder(db, id, intent, ctx.actorId, note);
  if (!result.ok) return fail(result.message);
  const { order, grantedItemIds } = result;
  await auditAdmin(ctx, intent === "paid" ? "order.paid" : "order.status", "order", id, { ref: order.ref, to: intent });
  // Stock changed: product pages show the new availability.
  if (intent === "confirmed" || intent === "cancelled") revalidateContent(CONTENT_TAGS.shop);
  // The order page, the list and the dashboard counts.
  revalidatePath("/admin", "layout");

  after(async () => {
    const details = await orderWithDetails(db, { id });
    if (!details) return;
    if (intent === "paid") await notifyStatus(db, details, "paid");
    else if (EMAIL_ON.includes(intent)) await notifyStatus(db, details, intent);
    if (grantedItemIds.length) await notifyDownloads(db, details, grantedItemIds);
  });
  return ok(intent === "paid" ? `Marked paid${grantedItemIds.length ? " and sent the download links" : ""}.` : `Order moved to ${STATUS_LABEL[intent].toLowerCase()}.`);
}
