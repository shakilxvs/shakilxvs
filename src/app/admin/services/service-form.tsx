"use client";

import { ChoiceListField } from "@/components/admin/form/choice-list-field";
import { EditorForm } from "@/components/admin/form/editor-form";
import { ImageField } from "@/components/admin/form/image-field";
import { LinesField, SelectField, SlugField, TextArea, TextField } from "@/components/admin/form/fields";
import { PairsField } from "@/components/admin/form/pairs-field";
import { PublishPanel } from "@/components/admin/form/publish-panel";
import { SeoFields } from "@/components/admin/form/seo-fields";
import type { SeoFields as SeoValue } from "@/lib/db/schema";
import { saveService } from "@/modules/services/admin-actions";

export type ServiceFormValues = {
  id: string;
  status?: string;
  updatedAt?: string;
  name: string;
  slug: string;
  pastel: number;
  short: string;
  headline: string;
  lead: string;
  includes: { title: string; text: string }[];
  deliverables: string[];
  tools: string[];
  serviceTypes: string[];
  category: string;
  image: { path: string; alt: string; width: number; height: number } | null;
  faqs: { q: string; a: string }[];
  relatedProjects: string[];
  seo?: SeoValue | null;
};

const PASTELS = [1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `Pastel ${n}` }));

export function ServiceForm({ v, projects }: { v: ServiceFormValues; projects: { value: string; label: string }[] }) {
  return (
    <EditorForm action={saveService} aria-label={v.id ? `Edit ${v.name}` : "New service"}>
      <input type="hidden" name="id" value={v.id} />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-label="Basics">
            <div className="a-fields">
              <div className="a-row2">
                <TextField name="name" label="Name" required defaultValue={v.name} maxLength={80} />
                <SelectField name="pastel" label="Card colour" defaultValue={String(v.pastel)} options={PASTELS} />
              </div>
              <SlugField from="name" prefix="/services/" defaultValue={v.slug} />
              <TextField name="category" label="Category" hint="Optional group above the service, e.g. “Build”. Services with the same category sit together." defaultValue={v.category} maxLength={60} />
              <TextField name="short" label="Card line" hint="One short line for cards and menus." defaultValue={v.short} maxLength={140} />
              <TextField name="headline" label="Headline" hint="The big line at the top of the service page." defaultValue={v.headline} maxLength={120} />
              <TextArea name="lead" label="Lead" hint="One or two sentences under the headline. Also the meta description." defaultValue={v.lead} rows={3} maxLength={300} />
              <ImageField name="image" label="Image" hint="Picture or illustration for the service page." defaultValue={v.image} />
            </div>
          </section>
          <section className="a-card" aria-label="Details">
            <div className="a-fields">
              <PairsField name="includes" label="What it covers" defaultValue={v.includes} titleLabel="Title" textLabel="Description" multiline />
              <LinesField name="deliverables" label="What you receive" defaultValue={v.deliverables} />
              <div className="a-row2">
                <LinesField name="tools" label="Tools" hint="Tools used inside projects. One per line." defaultValue={v.tools} />
                <LinesField name="serviceTypes" label="Search phrases" hint="Used in structured data. One per line." defaultValue={v.serviceTypes} />
              </div>
            </div>
          </section>
          <section className="a-card" aria-label="Questions and related work">
            <div className="a-fields">
              <PairsField
                name="faqs"
                label="Questions"
                hint="Questions only this service gets. The shared questions still show."
                defaultValue={v.faqs.map((f) => ({ title: f.q, text: f.a }))}
                titleLabel="Question"
                textLabel="Answer"
                multiline
                titleMax={200}
                textMax={1000}
              />
              <ChoiceListField name="relatedProjects" label="Related projects" hint="Case studies to show with this service, in the order you tick them." defaultValue={v.relatedProjects} options={projects} />
            </div>
          </section>
          <SeoFields v={v.seo} />
        </div>
        <PublishPanel status={v.status} record={{ kind: "service", id: v.id, noun: "service" }} publicHref={v.slug ? `/services/${v.slug}` : null} updatedAt={v.updatedAt} />
      </div>
    </EditorForm>
  );
}
