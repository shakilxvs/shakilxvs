"use client";

import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { TextArea, TextField } from "@/components/admin/form/fields";
import { archiveAnnouncement, deleteAnnouncement, postAnnouncement, restoreAnnouncement } from "@/modules/people/announcement-actions";

export function AnnouncementForm() {
  return (
    <EditorForm action={postAnnouncement} aria-label="New announcement">
      <div className="a-fields">
        <TextField name="title" label="Title" maxLength={120} required />
        <TextArea name="body" label="Message" rows={4} maxLength={2000} hint="Plain text. Team members see it on their hub." />
        <div>
          <SubmitButton intent="post">Post to the hub</SubmitButton>
        </div>
      </div>
    </EditorForm>
  );
}

export function ArchiveAnnouncement({ id }: { id: string }) {
  return (
    <EditorForm action={archiveAnnouncement} aria-label="Archive announcement">
      <input type="hidden" name="id" value={id} />
      <SubmitButton intent="archive" variant="bs" confirm="Take this announcement off the hub?">
        Archive
      </SubmitButton>
    </EditorForm>
  );
}

export function ArchivedAnnouncementActions({ id }: { id: string }) {
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <EditorForm action={restoreAnnouncement} aria-label="Restore announcement">
        <input type="hidden" name="id" value={id} />
        <SubmitButton intent="restore" variant="bs">
          Restore
        </SubmitButton>
      </EditorForm>
      <EditorForm action={deleteAnnouncement} aria-label="Delete announcement">
        <input type="hidden" name="id" value={id} />
        <SubmitButton intent="delete" variant="bs" confirm="Delete this announcement for good? This can't be undone.">
          Delete
        </SubmitButton>
      </EditorForm>
    </div>
  );
}
