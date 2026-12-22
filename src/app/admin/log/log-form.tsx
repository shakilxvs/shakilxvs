"use client";

import { useId, useState } from "react";
import { EditorForm, useFieldError } from "@/components/admin/form/editor-form";
import { CheckboxField, SelectField, SlugField, TagsField, TextArea, TextField } from "@/components/admin/form/fields";
import { ImageField } from "@/components/admin/form/image-field";
import { PublishPanel } from "@/components/admin/form/publish-panel";
import { saveLogPost } from "@/modules/log/admin-actions";

type Image = { path: string; alt: string; width: number; height: number } | null;
type LogType = "photo" | "video" | "text" | "audio";

export type LogFormValues = {
  id: string;
  status?: string;
  updatedAt?: string;
  slug: string;
  type: LogType;
  title: string;
  caption: string;
  /** "yyyy-mm-ddThh:mm", Dhaka time. */
  postedAt: string;
  place: string;
  media: Image;
  src: string;
  duration: string;
  tags: string[];
  featured: boolean;
  sample: boolean;
};

const TYPES: { value: LogType; label: string }[] = [
  { value: "photo", label: "Photo" },
  { value: "video", label: "Video" },
  { value: "text", label: "Note" },
  { value: "audio", label: "Voice memo" },
];

/** Date and time in Dhaka time (the site's clock). */
function DateTimeField({ name, label, hint, defaultValue }: { name: string; label: string; hint?: string; defaultValue: string }) {
  const id = useId();
  const error = useFieldError(name);
  const described = [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint ? (
        <span id={`${id}-hint`} className="a-hint">
          {hint}
        </span>
      ) : null}
      <input
        id={id}
        className="input"
        name={name}
        type="datetime-local"
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
      />
      {error ? (
        <p id={`${id}-err`} className="a-err">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function LogForm({ v }: { v: LogFormValues }) {
  const [type, setType] = useState<LogType>(v.type);
  const hasImage = type === "photo" || type === "video";
  const hasFile = type === "video" || type === "audio";
  return (
    <EditorForm action={saveLogPost} aria-label={v.id ? `Edit ${v.title || "LogBook post"}` : "New LogBook post"}>
      <input type="hidden" name="id" value={v.id} />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-label="Basics">
            <div className="a-fields">
              <div
                className="a-row2"
                onChange={(e) => {
                  const t: EventTarget = e.target;
                  if (t instanceof HTMLSelectElement && t.name === "type") setType(t.value as LogType);
                }}
              >
                <SelectField name="type" label="Type" required defaultValue={v.type} options={TYPES} />
                <DateTimeField name="postedAt" label="Posted at" hint="Dhaka time. Empty means now." defaultValue={v.postedAt} />
              </div>
              <TextField name="title" label="Title" hint={type === "text" ? "Optional for notes." : undefined} defaultValue={v.title} maxLength={140} />
              <SlugField label="Post id" from="title" prefix="/log/" defaultValue={v.slug} />
              <TextArea
                name="caption"
                label={type === "text" ? "Note" : "Caption"}
                required={type === "text"}
                hint={type === "text" ? "The note itself." : "Shown under the media."}
                defaultValue={v.caption}
                rows={type === "text" ? 8 : 4}
                maxLength={4000}
              />
              <div className="a-row2">
                <TextField name="place" label="Place" hint="Optional, e.g. Dhaka." defaultValue={v.place} maxLength={120} />
                <TagsField name="tags" label="Tags" defaultValue={v.tags} />
              </div>
            </div>
          </section>
          {/* Kept mounted (only hidden) so switching type back and forth keeps what was entered. */}
          <section className="a-card" aria-label="Media" hidden={!hasImage && !hasFile}>
            <div className="a-fields">
              <div hidden={!hasImage}>
                <ImageField
                  name="media"
                  label={type === "video" ? "Poster frame" : "Photo"}
                  hint={type === "video" ? "Still shown before the video plays." : undefined}
                  defaultValue={v.media}
                />
              </div>
              <div hidden={!hasFile}>
                <div className="a-row2">
                  <TextField
                    name="src"
                    label={type === "audio" ? "Audio file" : "Video file"}
                    type="url"
                    hint="Full https:// link (Cloudinary video/upload)."
                    defaultValue={v.src}
                    maxLength={500}
                  />
                  <TextField name="duration" label="Length" hint="Like 0:42." defaultValue={v.duration} maxLength={10} />
                </div>
              </div>
            </div>
          </section>
        </div>
        <PublishPanel status={v.status} record={{ kind: "log", id: v.id, noun: "LogBook entry" }} publicHref={v.slug ? `/log/${v.slug}` : null} updatedAt={v.updatedAt}>
          <CheckboxField name="featured" label="Featured" defaultChecked={v.featured} />
          <CheckboxField name="sample" label="Sample" hint="Labelled sample, shown only while placeholders are on." defaultChecked={v.sample} />
        </PublishPanel>
      </div>
    </EditorForm>
  );
}
