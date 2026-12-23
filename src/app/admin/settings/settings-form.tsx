"use client";

import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { CheckboxField, LinesField, TextArea, TextField } from "@/components/admin/form/fields";
import { ImageField } from "@/components/admin/form/image-field";
import { PairsField } from "@/components/admin/form/pairs-field";
import type { SiteSettings } from "@/modules/settings/defaults";
import { saveSettings } from "@/modules/settings/admin-actions";

/**
 * `version` (the last save time) remounts the fields with the saved values after a save. The form
 * itself stays mounted, so its "Settings saved" message is kept.
 */
export function SettingsForm({ v, updatedAt, version }: { v: SiteSettings; updatedAt?: string; version: string }) {
  return (
    <EditorForm action={saveSettings} aria-label="Site settings">
      <div className="a-editor" key={version}>
        <div className="a-stack">
          <section className="a-card" aria-labelledby="set-site">
            <div className="a-card-h">
              <h2 id="set-site">Site</h2>
            </div>
            <div className="a-fields">
              <CheckboxField
                name="showPlaceholders"
                label="Show sample content"
                hint="Shows published items marked Sample (team members, LogBook posts, shop products, and any sample role you publish) on the live site, so the pages are full until your own content is in. Sample roles start as drafts. Turn it off to hide them all at once. Labelled empty slots like [Pay band] appear only on previews, never on shakilxvs.com."
                defaultChecked={v.showPlaceholders}
              />
              <CheckboxField
                name="showClientLogos"
                label="Show the “Worked with” strip"
                hint="The client marks on the home, about and work pages. Off until you add real client logos in Logos; it never shows sample logos."
                defaultChecked={v.showClientLogos}
              />
              <TextField
                name="clientLogosTitle"
                label="“Worked with” heading"
                hint="The heading above the client marks."
                required
                defaultValue={v.clientLogosTitle}
                maxLength={60}
              />
              <div className="a-row2">
                <TextField
                  name="replyWindow"
                  label="Reply window"
                  hint="Shown on the contact page, e.g. “one working day”. Leave empty to promise nothing."
                  defaultValue={v.replyWindow}
                  maxLength={60}
                />
                <TextField name="contactEmail" label="Contact email" type="email" required defaultValue={v.contactEmail} maxLength={200} />
              </div>
            </div>
          </section>
          <section className="a-card" aria-labelledby="set-social">
            <div className="a-card-h">
              <h2 id="set-social">Social links</h2>
            </div>
            <div className="a-fields">
              <PairsField
                name="socials"
                label="Links"
                hint="The studio's profiles, in this order. Shown in the footer, the Social presence block, the email footer and search results. Only https links show as profiles; with none, the built-in list is used."
                defaultValue={v.socials.map((s) => ({
                  title: s.label,
                  text: s.href,
                }))}
                titleLabel="Label"
                textLabel="https:// link"
              />
            </div>
          </section>
          <section className="a-card" aria-labelledby="set-seo">
            <div className="a-card-h">
              <h2 id="set-seo">Search and sharing</h2>
            </div>
            <div className="a-fields">
              <TextField
                name="seoTitle"
                label="Default page title"
                hint="The title search engines show when a page sets none. Leave empty for the studio name."
                defaultValue={v.seoTitle}
                maxLength={70}
              />
              <TextArea
                name="seoDescription"
                label="Default description"
                hint="Used where a page has no description of its own. About 150 characters."
                defaultValue={v.seoDescription}
                rows={3}
                maxLength={200}
              />
              <div className="a-row2">
                <TextField
                  name="orgName"
                  label="Studio name for search engines"
                  hint="Used in structured data and after every page title (“Page · name”). Empty = shakilxvs."
                  defaultValue={v.seoDefaults.orgName}
                  maxLength={80}
                />
                <TextField
                  name="shareKicker"
                  label="Share card label"
                  hint="The small label on the share card. Empty = “Product and technology studio”."
                  defaultValue={v.seoDefaults.shareKicker}
                  maxLength={40}
                />
              </div>
              <TextArea
                name="orgDescription"
                label="Studio description for search engines"
                hint="What search engines and AI answers read about the studio. Empty = the default description, else the built-in one."
                defaultValue={v.seoDefaults.orgDescription}
                rows={3}
                maxLength={300}
              />
              <LinesField
                name="sameAs"
                label="Other profiles"
                hint="Extra https:// links that belong to the studio (Clutch, Crunchbase, Behance…), one per line. The Social links above are always included."
                defaultValue={v.seoDefaults.sameAs}
                rows={3}
              />
              <TextField
                name="shareTitle"
                label="Share card title"
                hint="The big line on the card shown when a page without its own share image is posted. Empty = “We build the software your business runs on.”"
                defaultValue={v.seoDefaults.shareTitle}
                maxLength={90}
              />
              <ImageField
                name="shareImage"
                label="Share image"
                hint="Upload your own 1200×630 image to use instead of the generated card. Pages with their own share image keep it."
                defaultValue={v.seoDefaults.shareImage}
              />
            </div>
          </section>
        </div>
        <aside className="a-card a-side-panel" aria-label="Save">
          <div className="a-fields" style={{ gap: 12 }}>
            <SubmitButton intent="save">Save settings</SubmitButton>
            <p className="a-hint" style={{ margin: 0 }}>
              Saving updates every public page.
            </p>
            {updatedAt ? (
              <p className="a-hint" style={{ margin: 0 }}>
                Last saved {updatedAt}
              </p>
            ) : null}
          </div>
          {/* The panel follows the long form down; these jump to its sections. */}
          <nav className="a-toc" aria-label="On this page">
            <p className="a-toc-h">On this page</p>
            <a href="#set-site">Site</a>
            <a href="#set-social">Social links</a>
            <a href="#set-seo">Search and sharing</a>
          </nav>
        </aside>
      </div>
    </EditorForm>
  );
}
