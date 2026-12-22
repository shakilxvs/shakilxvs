"use client";

import { SeoFields } from "@/components/admin/form/seo-fields";
import type { SeoFields as SeoValue } from "@/lib/db/schema";
import { EditorForm } from "@/components/admin/form/editor-form";
import { CheckboxField, SelectField, SlugField, TagsField, TextArea, TextField } from "@/components/admin/form/fields";
import { ChoiceListField } from "@/components/admin/form/choice-list-field";
import { GalleryField } from "@/components/admin/form/gallery-field";
import { ImageField } from "@/components/admin/form/image-field";
import { MarkdownField } from "@/components/admin/form/markdown-field";
import { PublishPanel } from "@/components/admin/form/publish-panel";
import { saveProject } from "@/modules/projects/admin-actions";
import { PROJECT_STATE_LABELS } from "@/modules/projects/types";

const STATES = [
  { value: "", label: "Not stated" },
  ...Object.entries(PROJECT_STATE_LABELS).map(([value, label]) => ({ value, label })),
];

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
  role: string;
  challenges: string;
  solutions: string;
  gallery: NonNullable<Image>[];
  repoUrl: string;
  projectState: string;
  relatedServices: string[];
  featured: boolean;
  studioTag: string;
  showStudioTag: boolean;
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
                <TextField name="client" label="Client" hint="Leave empty for the studio's own builds." defaultValue={v.client} maxLength={120} />
                <TextField name="industry" label="Industry" defaultValue={v.industry} maxLength={80} />
              </div>
              <div className="a-row2">
                <TextField
                  name="studioTag"
                  label="Tag when there is no client"
                  hint="A small tag on the card and the case study, shown only while Client is empty. Leave empty for “Studio build”."
                  placeholder="Studio build"
                  defaultValue={v.studioTag}
                  maxLength={40}
                />
                <CheckboxField name="showStudioTag" label="Show the tag" hint="Untick to show no tag on this project." defaultChecked={v.showStudioTag} />
              </div>
              <SelectField name="practice" label="Practice" required hint="The service this work sits under." defaultValue={v.practice} options={practices} />
              <TextArea name="summary" label="Summary" hint="One line for cards. Also the meta description." defaultValue={v.summary} rows={2} maxLength={300} />
              <TextField name="role" label="Our role" hint="What we did on it, e.g. “Design and build, ongoing support”." defaultValue={v.role} maxLength={200} />
              <div className="a-row2">
                <TextField name="liveUrl" label="Live site" type="url" hint="Full https:// link. Leave empty if it is not public." defaultValue={v.liveUrl} maxLength={500} />
                <TextField name="repoUrl" label="Public repository" type="url" hint="Full https:// link. Leave empty if the code is private." defaultValue={v.repoUrl} maxLength={500} />
              </div>
              <SelectField name="projectState" label="Project state" hint="Where the project stands. Not the same as publishing it." defaultValue={v.projectState} options={STATES} />
            </div>
          </section>
          <section className="a-card" aria-label="Case study">
            <div className="a-fields">
              <ImageField name="image" label="Screenshot" hint="Full-page screenshot of the live site." defaultValue={v.image} />
              <MarkdownField name="body" label="Overview" hint="Paragraphs separated by a blank line." defaultValue={v.body} maxLength={40000} />
              <MarkdownField name="challenges" label="Challenges" hint="The problem. Paragraphs separated by a blank line." defaultValue={v.challenges} maxLength={20000} />
              <MarkdownField name="solutions" label="Solutions" hint="What was built. Paragraphs separated by a blank line." defaultValue={v.solutions} maxLength={20000} />
              <GalleryField name="gallery" label="Gallery" hint="More screenshots after the cover, in this order." defaultValue={v.gallery} />
              <div className="a-row2">
                <TagsField name="stack" label="Stack" defaultValue={v.stack} />
                <TagsField name="tags" label="Tags" defaultValue={v.tags} />
              </div>
              <ChoiceListField name="relatedServices" label="Related services" hint="Other services this work shows, besides its practice. Up to six." defaultValue={v.relatedServices} options={practices} />
            </div>
          </section>
          <SeoFields v={v.seo} />
        </div>
        <PublishPanel status={v.status} record={{ kind: "project", id: v.id, noun: "case study" }} publicHref={v.slug ? `/work/${v.slug}` : null} updatedAt={v.updatedAt}>
          <CheckboxField name="featured" label="Featured" hint="The first three featured, in order, show on the home page." defaultChecked={v.featured} />
          <CheckboxField name="needsReview" label="Needs review" hint="Copy written for the rebuild and not yet approved." defaultChecked={v.needsReview} />
        </PublishPanel>
      </div>
    </EditorForm>
  );
}
