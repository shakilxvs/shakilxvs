"use client";

import { confirmThenSubmit } from "@/components/admin/controls/confirm";
import { EditorForm, useFormPending } from "@/components/admin/form/editor-form";
import { inviteClientToPortal, removeClientPortalAccess, revokePortalInvite, saveClientProjects } from "@/modules/portal/admin-actions";

function Button({ children, variant = "bs", confirm }: { children: React.ReactNode; variant?: "bp" | "bs"; confirm?: string }) {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      className={`btn ${variant} a-btn`}
      disabled={pending}
      onClick={confirm ? confirmThenSubmit(confirm) : undefined}
    >
      {children}
    </button>
  );
}

export function PortalInviteForm({ clientId, resend }: { clientId: string; resend: boolean }) {
  return (
    <EditorForm action={inviteClientToPortal} aria-label="Portal invite">
      <input type="hidden" name="clientId" value={clientId} />
      <Button variant="bp">{resend ? "Send a new portal invite" : "Invite to portal"}</Button>
    </EditorForm>
  );
}

export function RevokePortalInviteForm({ inviteId }: { inviteId: string }) {
  return (
    <EditorForm action={revokePortalInvite} aria-label="Revoke portal invite">
      <input type="hidden" name="inviteId" value={inviteId} />
      <Button>Revoke invite</Button>
    </EditorForm>
  );
}

export function RemovePortalAccessForm({ clientId }: { clientId: string }) {
  return (
    <EditorForm action={removeClientPortalAccess} aria-label="Remove portal access">
      <input type="hidden" name="clientId" value={clientId} />
      <Button confirm="Remove portal access? They will no longer see this client's invoices or projects. You can invite them again later.">Remove portal access</Button>
    </EditorForm>
  );
}

export function PortalProjectsForm({ clientId, projects, linked }: { clientId: string; projects: { id: string; title: string; status: string }[]; linked: string[] }) {
  const on = new Set(linked);
  return (
    <EditorForm action={saveClientProjects} aria-label="Portal projects">
      <input type="hidden" name="clientId" value={clientId} />
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ padding: 0, marginBottom: 8 }}>Projects they see</legend>
        {projects.length ? (
          <div className="a-stack" style={{ gap: 6, maxHeight: 260, overflowY: "auto" }}>
            {projects.map((p) => (
              <label key={p.id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input type="checkbox" name="projectIds" value={p.id} defaultChecked={on.has(p.id)} />
                <span>
                  {p.title}
                  {p.status !== "published" ? <span className="a-hint"> (not published)</span> : null}
                </span>
              </label>
            ))}
          </div>
        ) : (
          <span className="a-hint">No projects yet.</span>
        )}
      </fieldset>
      <div style={{ marginTop: 12 }}>
        <Button>Save projects</Button>
      </div>
    </EditorForm>
  );
}
