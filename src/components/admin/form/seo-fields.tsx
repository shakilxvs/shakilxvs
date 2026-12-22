"use client";

import type { SeoFields as SeoValue } from "@/lib/db/schema";
import { CheckboxField, TextArea, TextField } from "./fields";
import { ImageField } from "./image-field";

/**
 * "Search and sharing" card for an entity editor. Field names match src/modules/admin/seo-schema.ts.
 * Empty fields fall back to the built-in title, description and share image.
 */
export function SeoFields({ v, id = "seo" }: { v?: SeoValue | null; id?: string }) {
  return (
    <section className="a-card" aria-labelledby={`${id}-h`}>
      <div className="a-card-h">
        <h2 id={`${id}-h`}>Search and sharing</h2>
      </div>
      <div className="a-fields">
        <TextField
          name="seoTitle"
          label="Search title"
          hint="Shown in search results and link previews. Empty = the built-in title."
          defaultValue={v?.title}
          maxLength={70}
        />
        <TextArea
          name="seoDescription"
          label="Search description"
          hint="About 150 characters. Empty = the built-in description."
          defaultValue={v?.description}
          rows={3}
          maxLength={200}
        />
        <ImageField name="seoImage" label="Share image" hint="1200×630 works best. Empty = the generated image." defaultValue={v?.image ?? null} />
        <CheckboxField name="seoNoindex" label="Hide from search engines" hint="Adds noindex and leaves it out of the sitemap." defaultChecked={v?.noindex} />
      </div>
    </section>
  );
}
