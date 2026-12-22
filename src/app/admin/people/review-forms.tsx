"use client";

import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { TextArea } from "@/components/admin/form/fields";
import { approveProfile, requestProfileChanges } from "@/modules/people/team-actions";

export function ApproveForm({ id, pendingAt }: { id: string; pendingAt: string }) {
  return (
    <EditorForm action={approveProfile} aria-label="Approve profile">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="pendingAt" value={pendingAt} />
      <SubmitButton intent="approve">Approve and publish</SubmitButton>
    </EditorForm>
  );
}

export function RequestChangesForm({ id }: { id: string }) {
  return (
    <EditorForm action={requestProfileChanges} aria-label="Ask for changes">
      <input type="hidden" name="id" value={id} />
      <div className="a-fields" style={{ padding: 0, gap: 12 }}>
        <TextArea name="note" label="What to change" rows={2} maxLength={600} hint="Shown to the member in the team hub." />
        <SubmitButton intent="changes" variant="bs">
          Ask for changes
        </SubmitButton>
      </div>
    </EditorForm>
  );
}
