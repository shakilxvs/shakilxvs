"use client";

import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { TextField } from "@/components/admin/form/fields";
import type { LifecycleAction } from "@/modules/people/lifecycle";
import { inviteMember, memberLifecycle, resendMemberInvite } from "@/modules/people/team-actions";

export function InviteMemberForm() {
  return (
    <section className="a-card" aria-label="Invite">
      <EditorForm action={inviteMember} aria-label="Invite a team member">
        <div className="a-fields">
          <TextField name="name" label="Name" required maxLength={120} />
          <TextField name="email" label="Email" type="email" required maxLength={200} hint="The invite goes here. It becomes their sign-in." />
          <TextField name="role" label="Role on the team" maxLength={80} hint="Shown in the invite and copied to their profile." />
          <div>
            <SubmitButton intent="invite">Send invite</SubmitButton>
          </div>
        </div>
      </EditorForm>
    </section>
  );
}

const BUTTON: Record<LifecycleAction, { label: string; confirm?: string; variant?: "bp" | "bs" }> = {
  reject: { label: "Reject", confirm: "Reject this member? They lose access and the profile is archived.", variant: "bs" },
  suspend: { label: "Suspend", confirm: "Suspend this member? They are signed out everywhere and can't sign in until you reactivate them.", variant: "bs" },
  reactivate: { label: "Reactivate" },
  archive: { label: "Archive", confirm: "Archive this person? They lose access. The profile and history are kept.", variant: "bs" },
  revoke: { label: "Revoke access", confirm: "Revoke access? An invite link stops working; a member loses the team hub and is signed out.", variant: "bs" },
};

export function LifecycleForm({ id, actions, invited }: { id: string; actions: LifecycleAction[]; invited: boolean }) {
  return (
    <EditorForm action={memberLifecycle} aria-label="Member access">
      <input type="hidden" name="id" value={id} />
      <div className="a-row2" style={{ gap: 8, flexWrap: "wrap" }}>
        {actions.map((a) => (
          <SubmitButton key={a} intent={a} variant={BUTTON[a].variant} confirm={BUTTON[a].confirm}>
            {invited && a === "revoke" ? "Revoke invite" : BUTTON[a].label}
          </SubmitButton>
        ))}
      </div>
    </EditorForm>
  );
}

export function ResendInviteForm({ id }: { id: string }) {
  return (
    <EditorForm action={resendMemberInvite} aria-label="Resend invite">
      <input type="hidden" name="id" value={id} />
      <SubmitButton intent="resend" variant="bs">
        Send a new invite
      </SubmitButton>
    </EditorForm>
  );
}
