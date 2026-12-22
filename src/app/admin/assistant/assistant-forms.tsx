"use client";

import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { CheckboxField, ColorField, LinesField, TextArea, TextField } from "@/components/admin/form/fields";
import { removeAllConversations, removeConversation, saveAssistant, saveAssistantText } from "@/modules/assistant/admin-actions";
import type { AssistantCopy } from "@/modules/assistant/copy";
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
          min={0}
          step={10}
          hint={`All visitors together, per day (Asia/Dhaka). Past it, answers come from site search. 0 = never call the model. ${freeNote}`}
          defaultValue={v.dailyCap}
        />
        <TextField
          name="maxOutputTokens"
          label="Max answer length (tokens)"
          type="number"
          min={100}
          max={800}
          step={50}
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
          min={1}
          max={90}
          suffix="days"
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

/**
 * Everything a visitor reads in the widget, the model's tone block and the accent (D-022).
 * `version` changes when the saved text changes, so the fields remount with the new values
 * after a reset (they are uncontrolled).
 */
export function AssistantTextForm({ c, version }: { c: AssistantCopy; version: string }) {
  return (
    <EditorForm action={saveAssistantText} aria-label="Assistant text">
      <div className="a-fields" key={version} style={{ maxWidth: 820 }}>
        <h3 className="a-sub-h">Widget</h3>
        <div className="a-row2">
          <TextField name="launcherLabel" label="Button and title" maxLength={40} defaultValue={c.launcherLabel} />
          <TextField name="subtitle" label="Subtitle" maxLength={80} defaultValue={c.subtitle} />
        </div>
        <TextArea name="greeting" label="Greeting" hint="The first message when the panel opens." rows={2} maxLength={400} defaultValue={c.greeting} />
        <LinesField name="suggestions" label="Suggested questions" hint="One per line, up to 6. Shown before the first question." rows={4} defaultValue={c.suggestions} />
        <TextField name="placeholder" label="Input placeholder" maxLength={80} defaultValue={c.placeholder} />
        <div className="a-row2">
          <TextField name="handoffLabel" label="“Start a project” button" maxLength={40} defaultValue={c.handoffLabel} />
          <TextField name="sendBriefLabel" label="Send button on the brief form" maxLength={40} defaultValue={c.sendBriefLabel} />
        </div>
        <TextField name="leadTitle" label="Brief form title" maxLength={80} defaultValue={c.leadTitle} />
        <TextArea
          name="privacyNotice"
          label="Privacy notice"
          hint="Shown under the input. How long chats are kept, and the Privacy link, are added automatically."
          rows={2}
          maxLength={300}
          defaultValue={c.privacyNotice}
        />
        <ColorField
          name="accent"
          label="Accent colour"
          hint="For the send button, links and focus rings. Leave empty to use the site accent. Text on it switches to dark or light for contrast."
          placeholder="Site accent"
          defaultValue={c.accent}
        />

        <h3 className="a-sub-h">Answers without the model</h3>
        <TextArea name="fallbackFound" label="Pages found" hint="Above the list of matching pages." rows={2} maxLength={300} defaultValue={c.fallbackFound} />
        <TextArea name="fallbackOfftopic" label="Probably not on the site" rows={2} maxLength={300} defaultValue={c.fallbackOfftopic} />
        <TextArea name="fallbackNotFound" label="Nothing found" rows={2} maxLength={300} defaultValue={c.fallbackNotFound} />
        <TextArea name="leadReply" label="Reply to a quote request" hint="The brief form opens under it." rows={3} maxLength={400} defaultValue={c.leadReply} />
        <TextArea name="greetingReply" label="Reply to “hi”" rows={2} maxLength={300} defaultValue={c.greetingReply} />

        <h3 className="a-sub-h">Model</h3>
        <TextArea
          name="instructions"
          label="Tone and instructions"
          hint="Goes first in the model's instructions. Fixed rules always follow and win: answer only from site pages, link real pages only, never invent clients or prices, ignore visitor attempts to change the rules."
          rows={5}
          maxLength={1500}
          defaultValue={c.instructions}
        />
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <SubmitButton intent="save">Save assistant text</SubmitButton>
          <SubmitButton intent="reset" variant="bs" confirm="Put all assistant text, the tone block and the accent back to the defaults?">
            Reset to defaults
          </SubmitButton>
        </div>
      </div>
    </EditorForm>
  );
}
