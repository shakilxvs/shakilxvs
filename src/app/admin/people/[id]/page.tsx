import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead, StatusPill, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { DangerZone } from "@/components/admin/records";
import { deletePerson } from "@/modules/people/delete-actions";
import { adminGetPerson, adminPersonHire } from "@/modules/people/admin";
import { DISCIPLINES } from "@/modules/people/content";
import { allowedActions, STATUS_LABEL } from "@/modules/people/lifecycle";
import { describeExperience, describeProjects, describeTech } from "@/modules/people/profile-extras";
import { featurableProjects } from "@/modules/portfolio/queries";
import { LifecycleForm, ResendInviteForm } from "../lifecycle-forms";
import { PersonForm } from "../person-form";
import { ApproveForm, RequestChangesForm } from "../review-forms";
import "../../inquiries/inquiries.css";

const VIS_LABEL: Record<string, string> = { public: "Public on /team", team: "Team hub only", hidden: "Hidden" };

function show(v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => (typeof x === "object" && x ? `${(x as { label: string }).label}: ${(x as { href: string }).href}` : String(x))).join("\n");
  if (v && typeof v === "object") return "New photo";
  return String(v ?? "");
}

export const metadata: Metadata = { title: "Edit team member" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ approved?: string }> }) {
  const [{ id }, { approved }] = await Promise.all([params, searchParams]);
  const { db } = await requireAdmin(`/admin/people/${id}`);
  const [r, hire, work] = await Promise.all([adminGetPerson(db, id), adminPersonHire(db, id), featurableProjects()]);
  if (!r) notFound();
  const disciplines = DISCIPLINES.map((d) => ({ value: d.slug, label: d.name }));
  // Keep a discipline that is no longer in the list selectable, so a save does not silently change it.
  if (!disciplines.some((d) => d.value === r.discipline)) disciplines.push({ value: r.discipline, label: r.discipline });
  const actions = allowedActions({ status: r.status, suspended: Boolean(r.suspendedAt), isFounder: r.isFounder });
  const ACCESS_NOTE: Record<string, string> = {
    invited: "Invite sent. They haven't joined yet.",
    pending: "Joined. Waiting for you to approve their profile.",
    active: "Has the team hub.",
    on_leave: "On leave. Still has the team hub.",
    former: "No access. Former member.",
    archived: "No access. Archived.",
  };
  return (
    <>
      <PageHead title={r.name} lead={r.sample ? `/team/${r.handle} · Sample` : `/team/${r.handle}`} />
      {approved === "1" && r.approvedAt && !r.pendingProfile ? (
        <div role="status" style={{ marginBottom: 20 }}>
          <p className="a-banner" data-tone="ok" style={{ margin: 0 }}>
            {r.status === "active" && r.visibility === "public" ? (
              <>
                Approved. Live at <a href={`/team/${r.handle}`}>/team/{r.handle}</a>.
              </>
            ) : (
              "Approved."
            )}
          </p>
        </div>
      ) : null}
      {r.pendingProfile ? (
        <section className="a-card" aria-labelledby="pp-h" style={{ marginBottom: 20 }}>
          <div className="a-card-h">
            <h2 id="pp-h">{r.pendingAt ? "Profile waiting for approval" : "Sent back for changes"}</h2>
            <span className="a-pill" data-tone="warn">
              {r.pendingAt ? `Submitted ${fmtDate(r.pendingAt, true)}` : "Changes requested"}
            </span>
          </div>
          <dl className="a-dl">
            {(
              [
                ["Name", r.name, r.pendingProfile.name],
                ["Handle", r.handle, r.pendingProfile.handle],
                ["Role", r.role, r.pendingProfile.role],
                ["Location", r.location, r.pendingProfile.location],
                ["Bio", r.bio, r.pendingProfile.bio],
                ["Focus areas", r.focus, r.pendingProfile.focus],
                ["Skills", r.skills, r.pendingProfile.skills ?? r.skills],
                ["Technologies", describeTech(r.technologies), describeTech(r.pendingProfile.technologies ?? r.technologies)],
                ["Experience", describeExperience(r.experience), describeExperience(r.pendingProfile.experience ?? r.experience)],
                ["Projects", describeProjects(r.projects, work), describeProjects(r.pendingProfile.projects ?? r.projects, work)],
                ["Social links", r.socials, r.pendingProfile.socials],
                ["Photo", r.photo?.path ?? "", r.pendingProfile.photo?.path ?? ""],
                ["Visibility", r.visibility, VIS_LABEL[r.pendingProfile.visibility]],
              ] as [string, unknown, unknown][]
            )
              .filter(([, before, after]) => show(before) !== show(after))
              .map(([label, , after]) => (
                <div key={label} style={{ display: "contents" }}>
                  <dt>{label}</dt>
                  <dd style={{ whiteSpace: "pre-wrap" }}>{show(after) || <span className="a-hint">Empty</span>}</dd>
                </div>
              ))}
          </dl>
          {r.pendingAt ? (
            <div className="a-card-b a-row2" style={{ borderTop: "1px solid var(--line)" }}>
              <ApproveForm id={r.id} pendingAt={new Date(r.pendingAt).toISOString()} />
              <RequestChangesForm id={r.id} />
            </div>
          ) : r.reviewNote ? (
            <p className="a-msg a-hint">Your note: {r.reviewNote}</p>
          ) : null}
        </section>
      ) : null}
      {!r.placeholder && !r.isFounder ? (
        <section className="a-card" aria-labelledby="acc-h" style={{ marginBottom: 20 }}>
          <div className="a-card-h">
            <h2 id="acc-h">Access</h2>
            <span>
              <StatusPill status={r.status} label={STATUS_LABEL[r.status]} />
              {r.suspendedAt ? (
                <>
                  {" "}
                  <StatusPill status="suspended" />
                </>
              ) : null}
            </span>
          </div>
          <div className="a-card-b">
            <p className="a-hint" style={{ marginTop: 0 }}>
              {r.suspendedAt ? `Suspended ${fmtDate(r.suspendedAt, true)}. Can't sign in.` : ACCESS_NOTE[r.status]}
            </p>
            {hire ? (
              <p className="a-hint" style={{ marginTop: 0 }}>
                Hired through careers: <Link href={`/admin/applications/${hire.id}`}>application {hire.ref}</Link> for {hire.jobTitle}, invited {fmtDate(hire.invitedAt, true)}.
              </p>
            ) : null}
            {actions.length ? <LifecycleForm id={r.id} actions={actions} invited={r.status === "invited"} /> : null}
            {r.status === "invited" ? (
              <div style={{ marginTop: 12 }}>
                <ResendInviteForm id={r.id} />
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
      <PersonForm
        key={r.updatedAt.toISOString()}
        disciplines={disciplines}
        work={work.map((w) => ({ slug: w.slug, title: w.title }))}
        v={{
          id: r.id,
          savedStatus: r.status,
          savedVisibility: r.visibility,
          updatedAt: fmtDate(r.updatedAt, true),
          name: r.name,
          handle: r.handle,
          role: r.role,
          discipline: r.discipline,
          location: r.location,
          bio: r.bio,
          bioIsDraft: r.bioIsDraft,
          focus: r.focus,
          focusIsDraft: r.focusIsDraft,
          skills: r.skills,
          technologies: r.technologies,
          experience: r.experience,
          projects: r.projects,
          photo: r.photo,
          socials: r.socials,
          isFounder: r.isFounder,
          sample: r.sample,
          visibility: r.visibility,
          status: r.status,
          alumni: r.alumni,
          joinedOn: r.joinedOn ?? "",
          leftOn: r.leftOn ?? "",
        }}
      />
      {r.status === "archived" && !r.isFounder ? (
        <DangerZone
          action={deletePerson.bind(null, r.id)}
          confirm={`Delete ${r.name}'s profile for good? This can't be undone. Archived keeps it instead.`}
          hint="Removes the profile from admin and the site. Their past applications and the audit log stay."
        />
      ) : null}
    </>
  );
}
