"use client";

import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { CheckboxField, TextField } from "@/components/admin/form/fields";
import { ImageField } from "@/components/admin/form/image-field";
import type { ImageRef } from "@/lib/db/schema";
import { saveLogo } from "@/modules/showcase/admin-actions";

export function LogoForm({ v }: { v: { id: string; name: string; href: string; logo: ImageRef | null; visible: boolean } }) {
  return (
    <EditorForm action={saveLogo} aria-label="Client mark">
      <input type="hidden" name="id" value={v.id} />
      <section className="a-card" style={{ maxWidth: 720 }}>
        <div className="a-fields">
          <TextField name="name" label="Client name" required defaultValue={v.name} maxLength={80} hint="Shown as a text wordmark when there is no logo." />
          <TextField name="href" label="Link" defaultValue={v.href} maxLength={300} hint="A case study (/work/<slug>), a full https:// link, or empty." />
          <ImageField
            name="logo"
            label="Logo (optional)"
            hint="Only the client's real logo, from our Cloudinary. Shown in grey; a single-colour SVG or transparent PNG works best."
            defaultValue={v.logo}
          />
          <CheckboxField name="visible" label="Show on the site" defaultChecked={v.visible} />
          <div>
            <SubmitButton intent="save">Save</SubmitButton>
          </div>
        </div>
      </section>
    </EditorForm>
  );
}
