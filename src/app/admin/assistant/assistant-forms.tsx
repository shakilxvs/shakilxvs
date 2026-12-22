"use client";

import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { CheckboxField, TextField } from "@/components/admin/form/fields";
import { removeAllConversations, removeConversation, saveAssistant } from "@/modules/assistant/admin-actions";
import type { AssistantSettings } from "@/modules/assistant/store";

export function AssistantSettingsForm({ v, freeNote }: { v: AssistantSettings; freeNote: string }) {
  return (
    <EditorForm action={saveAssistant} aria-label="Assistant settings">
      <div className="a-fields">
        <CheckboxField
          name="enabled"
          label="Assistant on"
          hint="Shows the “Ask shakilxvs” button on public pages. Off: the button disappears and the chat endpoint refuses questions."
          defaultChecked={v.enabled}
        />
        <TextField
          name="dailyCap"
          label="Daily cap (model answers)"
          type="number"
          hint={`All visitors together, per day (Asia/Dhaka). Past it, answers come from site search. 0 = never call the model. ${freeNote}`}
          defaultValue={v.dailyCap}
        />
        <TextField
          name="maxOutputTokens"
          label="Max answer length (tokens)"
          type="number"
          hint="100 to 800. About 400 is four short sentences with links."
          defaultValue={v.maxOutputTokens}
        />
        <CheckboxField
          name="logConversations"
          label="Keep a conversation log"
          hint="Questions and answers, with a daily-salted IP hash (never the address). Off: only the daily counters are kept."
          defaultChecked={v.logConversations}
        />
        <TextField
          name="retentionDays"
          label="Keep logs for (days)"
          type="number"
          hint="1 to 90. Older logs are deleted automatically."
          defaultValue={v.retentionDays}
        />
        <div>
          <SubmitButton intent="save">Save assistant settings</SubmitButton>
        </div>
      </div>
    </EditorForm>
  );
}

export function DeleteConversation({ id }: { id: string }) {
  return (
    <EditorForm action={removeConversation} aria-label="Delete conversation">
      <input type="hidden" name="id" value={id} />
      <SubmitButton intent="delete" variant="bs" confirm="Delete this conversation log? This can't be undone.">
        Delete conversation
      </SubmitButton>
    </EditorForm>
  );
}

export function DeleteAllConversations({ count }: { count: number }) {
  return (
    <EditorForm action={removeAllConversations} aria-label="Delete all conversations">
      <SubmitButton intent="delete" variant="bs" confirm={`Delete all ${count} conversation logs? This can't be undone.`}>
        Delete all
      </SubmitButton>
    </EditorForm>
  );
}
