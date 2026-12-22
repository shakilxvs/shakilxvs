import Link from "next/link";
import { asc } from "drizzle-orm";
import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { CheckboxField, TextField } from "@/components/admin/form/fields";
import { StatusPill } from "@/components/admin/ui";
import { workBusinesses } from "@/lib/db/schema";
import { addMemberAction, removeMemberAction, resendInviteAction, savePrefsAction, setMemberActiveAction, updateMemberAction } from "@/modules/work/actions";
import { listActivity, listMembers, parseCursor } from "@/modules/work/queries";
import type { WorkActor } from "@/modules/work/service";
import { getOwnerPrefs, timeZones } from "@/modules/work/settings";
import { fmtWhen, workHref, type Params } from "./bits";

/** Owner-only screens: team access, activity log and notification settings. */

type Biz = { id: string; name: string; archivedAt: Date | null };

function AccessMatrix({ businesses, access }: { businesses: Biz[]; access: Record<string, "read" | "write"> }) {
  return (
    <div className="a-tbl-wrap">
      <table className="a-tbl w-matrix">
        <thead>
          <tr>
            <th>Business</th>
            <th>Access</th>
          </tr>
        </thead>
        <tbody>
          {businesses.map((b) => (
            <tr key={b.id}>
              <td>
                {b.name}
                {b.archivedAt ? <span className="a-hint"> (archived)</span> : null}
              </td>
              <td>
                <select className="input" name={`access:${b.id}`} defaultValue={access[b.id] ?? "none"} aria-label={`Access to ${b.name}`}>
                  <option value="none">No access</option>
                  <option value="read">Read only</option>
                  <option value="write">Can edit</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export async function TeamView({ actor, base }: { actor: WorkActor; base: string }) {
  const [members, businesses] = await Promise.all([
    listMembers(actor.db),
    actor.db.select({ id: workBusinesses.id, name: workBusinesses.name, archivedAt: workBusinesses.archivedAt }).from(workBusinesses).orderBy(asc(workBusinesses.position), asc(workBusinesses.name)),
  ]);
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="a-card" aria-label="Members">
        <div className="a-card-h">
          <h2>Members</h2>
          <span className="a-hint">{members.length} total</span>
        </div>
        {members.length ? (
          members.map((m) => (
            <details key={m.id} className="a-card-b" style={{ borderTop: "1px solid var(--line)" }}>
              <summary style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", cursor: "pointer" }}>
                <strong>{m.name || m.email}</strong>
                <span className="a-hint">{m.email}</span>
                {m.legacyUsername ? <span className="a-hint">XVSTask: {m.legacyUsername}</span> : null}
                <StatusPill status={m.active ? "active" : "paused"} label={m.active ? "Active" : "Disabled"} />
                <span className="a-hint">
                  {Object.values(m.access).filter((p) => p === "write").length} edit · {Object.values(m.access).filter((p) => p === "read").length} read
                </span>
              </summary>
              <div style={{ display: "grid", gap: 14, marginTop: 14 }}>
                <EditorForm action={updateMemberAction} aria-label={`Access for ${m.name || m.email}`}>
                  <input type="hidden" name="userId" value={m.id} />
                  <div className="a-fields">
                    <TextField name="name" label="Name" defaultValue={m.name} maxLength={80} />
                    <AccessMatrix businesses={businesses} access={m.access} />
                    <div>
                      <SubmitButton intent="save">Save access</SubmitButton>
                    </div>
                  </div>
                </EditorForm>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <EditorForm action={setMemberActiveAction} aria-label={m.active ? "Disable member" : "Enable member"}>
                    <input type="hidden" name="userId" value={m.id} />
                    {m.active ? null : <input type="hidden" name="active" value="on" />}
                    <SubmitButton intent="active" variant="bs" confirm={m.active ? `Disable ${m.name || m.email}? They are signed out and can't open Work until re-enabled.` : undefined}>
                      {m.active ? "Disable" : "Re-enable"}
                    </SubmitButton>
                  </EditorForm>
                  <EditorForm action={resendInviteAction} aria-label="Send password link">
                    <input type="hidden" name="email" value={m.email} />
                    <SubmitButton intent="invite" variant="bs">
                      Send password link
                    </SubmitButton>
                  </EditorForm>
                  <EditorForm action={removeMemberAction} aria-label="Remove from Work">
                    <input type="hidden" name="userId" value={m.id} />
                    <SubmitButton intent="remove" variant="bs" confirm={`Remove ${m.name || m.email} from Work? Their access and assignments are removed; their account and history stay.`}>
                      Remove from Work
                    </SubmitButton>
                  </EditorForm>
                </div>
              </div>
            </details>
          ))
        ) : (
          <div className="a-card-b">
            <p className="a-hint" style={{ margin: 0 }}>
              No members yet.
            </p>
          </div>
        )}
      </section>

      <section className="a-card" aria-label="Add a member">
        <div className="a-card-h">
          <h2>Add a member</h2>
        </div>
        <div className="a-card-b">
          <p className="a-hint" style={{ marginTop: 0 }}>
            They get the team role (for <Link href="/hub/work">/hub/work</Link>) and an email to set a password. If Google sign-in is on, they can also continue with Google using this address.
          </p>
          <EditorForm action={addMemberAction} aria-label="Add a member">
            <div className="a-fields">
              <div className="a-row2">
                <TextField name="email" type="email" label="Email" required maxLength={254} />
                <TextField name="name" label="Name" maxLength={80} />
              </div>
              <AccessMatrix businesses={businesses.filter((b) => !b.archivedAt)} access={{}} />
              <div>
                <SubmitButton intent="add">Add member</SubmitButton>
              </div>
            </div>
          </EditorForm>
          <p className="a-hint" style={{ marginBottom: 0 }}>
            See <Link href={workHref(base, { view: "activity" })}>Activity</Link> for what members changed.
          </p>
        </div>
      </section>
    </div>
  );
}

export async function ActivityView({ actor, base, params }: { actor: WorkActor; base: string; params: Params }) {
  const businesses = await actor.db.select({ id: workBusinesses.id, name: workBusinesses.name }).from(workBusinesses).orderBy(asc(workBusinesses.name));
  const businessId = businesses.some((b) => b.id === params.business) ? params.business : undefined;
  const { events, next } = await listActivity(actor.db, { before: parseCursor(params.before), limit: 50, businessId });
  return (
    <section className="a-card" aria-label="Activity">
      <div className="a-card-h">
        <h2>Activity</h2>
        <form action={base} style={{ display: "flex", gap: 8 }} aria-label="Filter activity">
          <input type="hidden" name="view" value="activity" />
          <select className="input" name="business" defaultValue={businessId ?? ""} aria-label="Business">
            <option value="">All businesses</option>
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <button type="submit" className="btn bs a-btn">
            Filter
          </button>
        </form>
      </div>
      {events.length ? (
        <div className="a-tbl-wrap">
          <table className="a-tbl">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th>Business</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtWhen(e.createdAt)}</td>
                  <td>{e.actorDisplayName}</td>
                  <td>
                    {e.title}
                    <div className="a-sub">{e.eventType.replace(/_/g, " ")}</div>
                  </td>
                  <td>{e.businessName ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="a-card-b">
          <p className="a-hint" style={{ margin: 0 }}>
            Nothing yet.
          </p>
        </div>
      )}
      <div className="a-card-b" style={{ display: "flex", gap: 8 }}>
        {params.before ? (
          <Link className="btn bs a-btn" href={workHref(base, { view: "activity", business: businessId ?? "" })}>
            Newest
          </Link>
        ) : null}
        {next ? (
          <Link className="btn bs a-btn" href={workHref(base, { view: "activity", business: businessId ?? "", before: next })}>
            Older
          </Link>
        ) : null}
      </div>
    </section>
  );
}

export async function SettingsView({ actor }: { actor: WorkActor }) {
  const prefs = await getOwnerPrefs(actor.db);
  const zones = timeZones();
  return (
    <section className="a-card" aria-label="Notification settings">
      <div className="a-card-h">
        <h2>Owner notifications</h2>
      </div>
      <div className="a-card-b">
        <EditorForm action={savePrefsAction} aria-label="Notification settings">
          <div className="a-fields">
            <TextField name="activityEmail" type="email" label="Your notification email" hint="Where member activity and deadline reminders go." defaultValue={prefs.activityEmail} maxLength={254} />
            <CheckboxField name="activityEmailEnabled" label="Email me when a member changes something" defaultChecked={prefs.activityEmailEnabled} />
            <CheckboxField name="deadlineRemindersEnabled" label="Deadline reminders 7, 2 and 1 days before (after 9:00 in my time zone)" defaultChecked={prefs.deadlineRemindersEnabled} />
            <div className="field">
              <label htmlFor="w-tz">Time zone</label>
              <input id="w-tz" className="input" name="timezone" list="w-tz-list" defaultValue={prefs.timezone} maxLength={64} />
              <datalist id="w-tz-list">
                {zones.map((z) => (
                  <option key={z} value={z} />
                ))}
              </datalist>
              <span className="a-hint">Type to search, e.g. America/New_York.</span>
            </div>
            <div>
              <SubmitButton intent="save">Save settings</SubmitButton>
            </div>
          </div>
        </EditorForm>
      </div>
    </section>
  );
}
