"use client";

import Link from "next/link";
import { EditorForm, SubmitButton, useFieldError } from "@/components/admin/form/editor-form";
import { ProfileExtrasFields, type WorkOption } from "@/components/people/profile-extras-fields";
import { CheckboxField, LinesField, SelectField, SlugField, TextArea, TextField } from "@/components/admin/form/fields";
import { ImageField } from "@/components/admin/form/image-field";
import { PairsField } from "@/components/admin/form/pairs-field";
import { StatusPill } from "@/components/admin/ui";
import type { ExperienceEntry, ImageRef, ProfileProject, SocialLink } from "@/lib/db/schema";
import { savePerson } from "@/modules/people/admin-actions";

export type PersonFormValues = {
  id: string;
  /** Saved values (undefined for a new person). */
  savedStatus?: string;
  savedVisibility?: string;
  updatedAt?: string;
  name: string;
  handle: string;
  role: string;
  discipline: string;
  location: string;
  bio: string;
  bioIsDraft: boolean;
  focus: string[];
  focusIsDraft: boolean;
  skills: string[];
  technologies: string[];
  experience: ExperienceEntry[];
  projects: ProfileProject[];
  photo: ImageRef | null;
  socials: SocialLink[];
  isFounder: boolean;
  sample: boolean;
  visibility: string;
  status: string;
  alumni: boolean;
  joinedOn: string;
  leftOn: string;
};

type Option = { value: string; label: string };

const VISIBILITY: Option[] = [
  { value: "public", label: "Public: listed on /team" },
  { value: "unlisted", label: "Unlisted: profile page only" },
  { value: "team", label: "Team only: the team hub, not the site" },
  { value: "hidden", label: "Hidden: nowhere on the site" },
];

const STATUS: Option[] = [
  { value: "active", label: "Active" },
  { value: "on_leave", label: "On leave: keeps the team hub" },
  { value: "former", label: "Former: signs them out, keeps history" },
  { value: "archived", label: "Archived: signs them out, hidden" },
];

/** Skills, technologies, experience and projects, with the admin form kit's field errors. */
function AdminExtras({ v, work }: { v: PersonFormValues; work: WorkOption[] }) {
  const errors = {
    skills: useFieldError("skills"),
    technologies: useFieldError("technologies"),
    experience: useFieldError("experience"),
    projects: useFieldError("projects"),
  };
  return (
    <ProfileExtrasFields
      initial={{ skills: v.skills, technologies: v.technologies, experience: v.experience, projects: v.projects }}
      work={work}
      errors={errors}
      hintClass="a-hint"
      errorClass="a-err"
    />
  );
}

export function PersonForm({ v, disciplines, work }: { v: PersonFormValues; disciplines: Option[]; work: WorkOption[] }) {
  return (
    <EditorForm action={savePerson} aria-label={v.id ? `Edit ${v.name}` : "New team member"}>
      <input type="hidden" name="id" value={v.id} />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-label="Basics">
            <div className="a-fields">
              <div className="a-row2">
                <TextField name="name" label="Name" required defaultValue={v.name} maxLength={80} />
                <TextField name="role" label="Role" hint="Job title, e.g. Product designer." defaultValue={v.role} maxLength={80} />
              </div>
              <SlugField name="handle" label="Handle" from="name" prefix="/team/" defaultValue={v.handle} />
              <div className="a-row2">
                <SelectField name="discipline" label="Discipline" hint="Used by the Team filter." defaultValue={v.discipline} options={disciplines} />
                <TextField name="location" label="Location" hint="City and country, or Remote." defaultValue={v.location} maxLength={80} />
              </div>
              <ImageField name="photo" label="Photo" hint="Portrait from the media library. Alt text describes the person." defaultValue={v.photo} />
            </div>
          </section>
          <section className="a-card" aria-label="Profile">
            <div className="a-fields">
              <TextArea name="bio" label="Bio" hint="A few sentences for the profile page." defaultValue={v.bio} rows={5} maxLength={1200} />
              <CheckboxField name="bioIsDraft" label="Bio is a draft" hint="A note for you while the person reviews it. Nothing is marked on the site; the bio is left out of search previews until this is off." defaultChecked={v.bioIsDraft} />
              <LinesField name="focus" label="Focus areas" hint="Short phrases. One per line." defaultValue={v.focus} />
              <CheckboxField name="focusIsDraft" label="Focus areas are a draft" hint="A note for you while the person confirms them. Nothing is marked on the site." defaultChecked={v.focusIsDraft} />
            </div>
          </section>
          <section className="a-card" aria-label="Skills, technologies, experience and projects">
            <div className="a-fields">
              <AdminExtras v={v} work={work} />
            </div>
          </section>
          <section className="a-card" aria-label="Social links">
            <div className="a-fields">
              <PairsField
                name="socials"
                label="Social links"
                hint="Public profiles, e.g. LinkedIn or GitHub. Use full https:// links."
                defaultValue={v.socials.map((s) => ({ title: s.label, text: s.href }))}
                titleLabel="Label"
                textLabel="https://"
              />
            </div>
          </section>
          <section className="a-card" aria-label="Dates and flags">
            <div className="a-fields">
              <div className="a-row2">
                <TextField name="joinedOn" label="Joined on" type="date" defaultValue={v.joinedOn} />
                <TextField name="leftOn" label="Left on" type="date" hint="Filled with today when the status changes to Former." defaultValue={v.leftOn} />
              </div>
              <CheckboxField name="isFounder" label="Founder" hint="Shown with the founder's site-wide links." defaultChecked={v.isFounder} />
              <CheckboxField
                name="sample"
                label="Sample person"
                hint="Stand-in content, marked Sample in the admin. Shown on the site while Settings → Show sample content is on. Untick it once this is a real person."
                defaultChecked={v.sample}
              />
            </div>
          </section>
        </div>
        <PersonPanel v={v} />
      </div>
    </EditorForm>
  );
}

/** Right-hand panel: visibility, status and one Save button (people have no draft/publish). */
function PersonPanel({ v }: { v: PersonFormValues }) {
  const isNew = !v.savedStatus;
  const onSite =
    (v.savedStatus === "active" || (v.savedStatus === "former" && v.alumni)) &&
    (v.savedVisibility === "public" || v.savedVisibility === "unlisted") &&
    Boolean(v.handle);
  // Invited and pending come from the invite flow: shown when current, never offered otherwise.
  const status =
    v.status === "pending"
      ? [{ value: "pending", label: "Pending approval" }, ...STATUS]
      : v.status === "invited"
        ? [{ value: "invited", label: "Invited: not joined yet" }]
        : STATUS;
  return (
    <aside className="a-card a-side-panel" aria-label="Visibility">
      <div className="a-card-h">
        <h2>Visibility</h2>
        {isNew ? <StatusPill status="draft" label="New" /> : <StatusPill status={v.savedVisibility ?? "hidden"} />}
      </div>
      <div className="a-fields" style={{ gap: 12 }}>
        <SelectField name="visibility" label="Who can see this profile" defaultValue={v.visibility} options={VISIBILITY} />
        <SelectField name="status" label="Status" defaultValue={v.status} options={status} />
        <CheckboxField
          name="alumni"
          label="Keep the profile page as alumni"
          hint="For Former members: the page stays up with an Alumni marker, never listed."
          defaultChecked={v.alumni}
        />
        <SubmitButton intent="save">{onSite ? "Save and update site" : "Save"}</SubmitButton>
        {onSite ? (
          // Opens in a new tab, so a prefetch only re-renders the public page in the background, and one still in
          // flight when Suspend or Save runs can cache the old profile after the change.
          <Link href={`/team/${v.handle}`} target="_blank" prefetch={false} className="a-hint" style={{ textDecoration: "underline" }}>
            View on the site
          </Link>
        ) : null}
        {v.updatedAt ? <p className="a-hint" style={{ margin: 0 }}>Last saved {v.updatedAt}</p> : null}
      </div>
    </aside>
  );
}
