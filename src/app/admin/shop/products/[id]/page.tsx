import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminDropOptions, adminGetProduct, adminShopSettings } from "@/modules/shop/admin";
import { dropNumber } from "@/modules/shop/display";
import { toMajor } from "@/modules/shop/money";
import { ProductForm } from "../../_components/product-form";

export const metadata: Metadata = { title: "Edit product" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/shop/products/${id}`);
  const [p, drops, { settings }] = await Promise.all([adminGetProduct(db, id), adminDropOptions(db), adminShopSettings(db)]);
  if (!p) notFound();
  return (
    <>
      <PageHead title={p.name} lead={`/shop/${p.slug}`} />
      <ProductForm
        key={p.updatedAt.toISOString()}
        currency={settings?.currency ?? "BDT"}
        drops={drops.map((d) => ({ value: d.id, label: `${dropNumber(d.number)}: ${d.name}` }))}
        v={{
          id: p.id,
          seo: p.seo,
          status: p.status,
          updatedAt: fmtDate(p.updatedAt, true),
          name: p.name,
          slug: p.slug,
          type: p.type,
          pricing: p.pricing,
          price: p.pricing === "paid" ? toMajor(p.price) : "",
          compareAt: p.compareAt ? toMajor(p.compareAt) : "",
          dropId: p.dropId ?? "",
          summary: p.summary,
          description: p.description,
          media: p.media ?? [],
          weightGrams: p.weightGrams ? String(p.weightGrams) : "",
          variants: p.variants.map((v) => ({ id: v.id, size: v.size, colour: v.colour, sku: v.sku ?? "", stock: v.stock === null ? "" : String(v.stock) })),
          files: p.files.map((f) => ({ id: f.id, publicId: f.publicId, resourceType: f.resourceType as "image" | "video" | "raw", format: f.format, bytes: f.bytes, filename: f.filename })),
          sample: p.sample,
        }}
      />
    </>
  );
}
