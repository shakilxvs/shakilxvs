"use client";

import { EditorForm } from "@/components/admin/form/editor-form";
import { SlugField, TextArea, TextField } from "@/components/admin/form/fields";
import { PublishPanel } from "@/components/admin/form/publish-panel";
import { saveDrop } from "@/modules/shop/admin-actions";

export type DropFormValues = { id: string; status?: string; updatedAt?: string; name: string; slug: string; number: number; releasedOn: string; story: string };

export function DropForm({ v }: { v: DropFormValues }) {
  return (
    <EditorForm action={saveDrop} aria-label={v.id ? `Edit ${v.name}` : "New Drop"}>
      <input type="hidden" name="id" value={v.id} />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-label="Drop">
            <div className="a-fields">
              <TextField name="name" label="Name" required defaultValue={v.name} maxLength={80} />
              <SlugField from="name" prefix="/shop/drops/" defaultValue={v.slug} />
              <div className="a-row2">
                <TextField name="number" label="Number" type="number" min={1} hint="Shown as Drop 01, Drop 02…" defaultValue={v.number} />
                <TextField name="releasedOn" label="Release date" type="date" defaultValue={v.releasedOn} />
              </div>
              <TextArea name="story" label="Story" hint="A few lines about the Drop. The first paragraph shows on the shop's front page." defaultValue={v.story} rows={8} maxLength={8000} />
            </div>
          </section>
        </div>
        <PublishPanel status={v.status} record={{ kind: "drop", id: v.id, noun: "drop" }} publicHref={v.slug ? `/shop/drops/${v.slug}` : null} updatedAt={v.updatedAt} />
      </div>
    </EditorForm>
  );
}
