"use client";

import { SeoFields } from "@/components/admin/form/seo-fields";
import type { SeoFields as SeoValue } from "@/lib/db/schema";
import { EditorForm } from "@/components/admin/form/editor-form";
import { SelectField, SlugField, TagsField, TextArea, TextField } from "@/components/admin/form/fields";
import { ImageField } from "@/components/admin/form/image-field";
import { MarkdownField } from "@/components/admin/form/markdown-field";
import { PublishPanel } from "@/components/admin/form/publish-panel";
import { savePost } from "@/modules/blog/admin-actions";

type Image = { path: string; alt: string; width: number; height: number } | null;

export type PostFormValues = {
  id: string;
  status?: string;
  updatedAt?: string;
  title: string;
  slug: string;
  excerpt: string;
  practice: string;
  tags: string[];
  body: string;
  cover: Image;
  author: string;
  readMinutes: number;
  publishedOn: string;
  revisedOn: string;
  seo?: SeoValue | null;
};

export function PostForm({ v, practices }: { v: PostFormValues; practices: { value: string; label: string }[] }) {
  return (
    <EditorForm action={savePost} aria-label={v.id ? `Edit ${v.title}` : "New insight"}>
      <input type="hidden" name="id" value={v.id} />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-label="Basics">
            <div className="a-fields">
              <TextField name="title" label="Title" required defaultValue={v.title} maxLength={140} />
              <SlugField from="title" prefix="/insights/" defaultValue={v.slug} />
              <TextArea name="excerpt" label="Excerpt" hint="One or two lines for cards. Also the meta description." defaultValue={v.excerpt} rows={2} maxLength={300} />
              <div className="a-row2">
                <SelectField name="practice" label="Topic" required hint="The practice this insight belongs to." defaultValue={v.practice} options={practices} />
                <TagsField name="tags" label="Tags" defaultValue={v.tags} />
              </div>
            </div>
          </section>
          <section className="a-card" aria-label="Article">
            <div className="a-fields">
              <ImageField name="cover" label="Cover" hint="Optional. Empty alt is fine: the title sits beside it." defaultValue={v.cover} />
              <MarkdownField name="body" label="Body" defaultValue={v.body} />
            </div>
          </section>
          <section className="a-card" aria-label="Details">
            <div className="a-fields">
              <div className="a-row2">
                <TextField name="author" label="Author" hint="Team handle." defaultValue={v.author} maxLength={40} />
                <TextField name="readMinutes" label="Reading time (minutes)" type="number" min={0} max={120} suffix="min" hint="0 works it out from the body." defaultValue={v.readMinutes} />
              </div>
              <div className="a-row2">
                <TextField name="publishedOn" label="Published on" type="date" hint="Empty: set to today when published." defaultValue={v.publishedOn} />
                <TextField name="revisedOn" label="Revised on" type="date" hint="Only for real revisions." defaultValue={v.revisedOn} />
              </div>
            </div>
          </section>
          <SeoFields v={v.seo} />
        </div>
        <PublishPanel status={v.status} record={{ kind: "post", id: v.id, noun: "insight" }} publicHref={v.slug ? `/insights/${v.slug}` : null} updatedAt={v.updatedAt} />
      </div>
    </EditorForm>
  );
}
