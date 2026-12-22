import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminDropOptions, adminShopSettings } from "@/modules/shop/admin";
import { dropNumber } from "@/modules/shop/display";
import { ProductForm } from "../../_components/product-form";

export const metadata: Metadata = { title: "New product" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/shop/products/new");
  const [drops, { settings }] = await Promise.all([adminDropOptions(db), adminShopSettings(db)]);
  return (
    <>
      <PageHead title="New product" lead="Starts as a draft. Publish when it is ready." />
      <ProductForm
        currency={settings?.currency ?? "BDT"}
        drops={drops.map((d) => ({ value: d.id, label: `${dropNumber(d.number)}: ${d.name}` }))}
        v={{
          id: "",
          name: "",
          slug: "",
          type: "physical",
          pricing: "paid",
          price: "",
          compareAt: "",
          dropId: "",
          summary: "",
          description: "",
          media: [],
          weightGrams: "",
          variants: [],
          files: [],
        }}
      />
    </>
  );
}
