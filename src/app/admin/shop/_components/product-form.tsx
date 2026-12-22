"use client";

import { SeoFields } from "@/components/admin/form/seo-fields";
import type { SeoFields as SeoValue } from "@/lib/db/schema";
import { useState } from "react";
import { EditorForm } from "@/components/admin/form/editor-form";
import { SelectField, SlugField, TextField } from "@/components/admin/form/fields";
import { MarkdownField } from "@/components/admin/form/markdown-field";
import { PublishPanel } from "@/components/admin/form/publish-panel";
import { saveProduct } from "@/modules/shop/admin-actions";
import { FilesField, type FileRow } from "./files-field";
import { GalleryField } from "./gallery-field";
import { VariantsField, type VariantRow } from "./variants-field";

export type ProductFormValues = {
  id: string;
  status?: string;
  updatedAt?: string;
  name: string;
  slug: string;
  type: "physical" | "digital";
  pricing: "free" | "paid";
  price: string;
  compareAt: string;
  dropId: string;
  summary: string;
  description: string;
  media: { path: string; alt: string; width: number; height: number }[];
  weightGrams: string;
  variants: VariantRow[];
  files: FileRow[];
  sample?: boolean;
  seo?: SeoValue | null;
};

/** Product editor: basics, price, photos, then stock (goods) or files (digital). */
export function ProductForm({ v, drops, currency }: { v: ProductFormValues; drops: { value: string; label: string }[]; currency: string }) {
  const [type, setType] = useState(v.type);
  const [pricing, setPricing] = useState(v.pricing);
  return (
    <EditorForm action={saveProduct} aria-label={v.id ? `Edit ${v.name}` : "New product"}>
      <input type="hidden" name="id" value={v.id} />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-label="Basics">
            <div className="a-fields">
              <TextField name="name" label="Name" required defaultValue={v.name} maxLength={120} />
              <SlugField from="name" prefix="/shop/" defaultValue={v.slug} />
              <div className="a-row2">
                <div className="field">
                  <label htmlFor="p-type">Type</label>
                  <select id="p-type" name="type" className="input" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
                    <option value="physical">Goods (shipped)</option>
                    <option value="digital">Digital (download)</option>
                  </select>
                </div>
                <SelectField name="dropId" label="Drop" defaultValue={v.dropId} options={[{ value: "", label: "No Drop" }, ...drops]} />
              </div>
              <TextField name="summary" label="One line" hint="Under the name on the product page, and in search results." defaultValue={v.summary} maxLength={160} />
              <MarkdownField name="description" label="Description" defaultValue={v.description} maxLength={20000} />
            </div>
          </section>

          <section className="a-card" aria-label="Price">
            <div className="a-fields">
              <div className="a-row2">
                <div className="field">
                  <label htmlFor="p-pricing">Pricing</label>
                  <select id="p-pricing" name="pricing" className="input" value={pricing} onChange={(e) => setPricing(e.target.value as typeof pricing)}>
                    <option value="paid">Paid</option>
                    <option value="free">Free</option>
                  </select>
                </div>
                {pricing === "paid" ? <TextField name="price" label={`Price (${currency})`} required defaultValue={v.price} placeholder="1200" maxLength={12} /> : <span />}
              </div>
              {pricing === "paid" ? (
                <div className="a-row2">
                  <TextField name="compareAt" label={`Compare-at price (${currency})`} hint="Optional. Shown struck through when higher than the price." defaultValue={v.compareAt} maxLength={12} />
                  {type === "physical" ? <TextField name="weightGrams" label="Weight (grams)" hint="Optional, for your courier." defaultValue={v.weightGrams} maxLength={6} /> : <span />}
                </div>
              ) : null}
            </div>
          </section>

          <section className="a-card" aria-label="Photos">
            <div className="a-fields">
              <GalleryField defaultValue={v.media} />
            </div>
          </section>

          <section className="a-card" aria-label={type === "physical" ? "Stock" : "Files"}>
            <div className="a-fields">
              {type === "physical" ? <VariantsField defaultValue={v.variants} /> : <FilesField defaultValue={v.files} />}
              {/* Keep the other half's value so switching type and back loses nothing. */}
              {type === "physical" ? <input type="hidden" name="files" value={JSON.stringify(v.files)} /> : <input type="hidden" name="variants" value="[]" />}
            </div>
          </section>
          <SeoFields v={v.seo} />
        </div>
        <PublishPanel status={v.status} record={{ kind: "product", id: v.id, noun: "product" }} publicHref={v.slug ? `/shop/${v.slug}` : null} updatedAt={v.updatedAt}>
          {v.sample ? <p className="a-hint" style={{ margin: 0 }}>Sample product: shown only while placeholders are on.</p> : null}
        </PublishPanel>
      </div>
    </EditorForm>
  );
}
