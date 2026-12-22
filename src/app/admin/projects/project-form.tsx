"use client";

import { SeoFields } from "@/components/admin/form/seo-fields";
import type { SeoFields as SeoValue } from "@/lib/db/schema";
import { EditorForm } from "@/components/admin/form/editor-form";
import { CheckboxField, SelectField, SlugField, TagsField, TextArea, TextField } from "@/components/admin/form/fields";
import { ImageField } from "@/components/admin/form/image-field";
import { MarkdownField } from "@/components/admin/form/markdown-field";
import { PublishPanel } from "@/components/admin/form/publish-panel";
import { saveProject } from "@/modules/projects/admin-actions";

type Image = { path: string; alt: string; width: number; height: number } | null;

export type ProjectFormValues = {
  id: string;
  status?: string;
  updatedAt?: string;
  title: string;
  slug: string;
  client: string;
  practice: string;
  industry: string;
  summary: string;
  body: string;
  stack: string[];
  tags: string[];
  image: Image;
  liveUrl: string;
  featured: boolean;
  needsReview: boolean;
  seo?: SeoValue | null;
};

export function ProjectForm({ v, practices }: { v: ProjectFormValues; practices: { value: string; label: string }[] }) {
  return (
    <EditorForm action={saveProject} aria-label={v.id ? `Edit ${v.title}` : "New project"}>
      <input type="hidden" name="id" value={v.id} />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-label="Basics">
            <div className="a-fields">
              <TextField name="title" label="Title" required defaultValue={v.title} maxLength={120} />
              <SlugField from="title" prefix="/work/" defaultValue={v.slug} />
              <div className="a-row2">
                <TextField name="client" label="Client" defaultValue={v.client} maxLength={120} />
                <TextField name="industry" label="Industry" defaultValue={v.industry} maxLength={80} />
              </div>
              <SelectField name="practice" label="Practice" required hint="The service this work sits under." defaultValue={v.practice} options={practices} />
              <TextArea name="summary" label="Summary" hint="One line for cards. Also the meta description." defaultValue={v.summary} rows={2} maxLength={300} />
              <TextField name="liveUrl" label="Live site" type="url" hint="Full https:// link. Leave empty if it is not public." defaultValue={v.liveUrl} maxLength={500} />
            </div>
          </section>
          <section className="a-card" aria-label="Case study">
            <div className="a-fields">
              <ImageField name="image" label="Screenshot" hint="Full-page screenshot of the live site." defaultValue={v.image} />
              <MarkdownField name="body" label="Overview" hint="Paragraphs separated by a blank line." defaultValue={v.body} maxLength={40000} />
              <div className="a-row2">
                <TagsField name="stack" label="Stack" defaultValue={v.stack} />
                <TagsField name="tags" label="Tags" defaultValue={v.tags} />
              </div>
            </div>
          </section>
          <SeoFields v={v.seo} />
        </div>
        <PublishPanel status={v.status} publicHref={v.slug ? `/work/${v.slug}` : null} updatedAt={v.updatedAt}>
          <CheckboxField name="featured" label="Featured" hint="The first three featured, in order, show on the home page." defaultChecked={v.featured} />
          <CheckboxField name="needsReview" label="Needs review" hint="Copy written for the rebuild and not yet approved." defaultChecked={v.needsReview} />
        </PublishPanel>
      </div>
    </EditorForm>
  );
}
