import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { DangerZone, InlineAction as RestoreApplicationButton } from "@/components/admin/records";
import { deleteApplication, restoreApplication } from "@/modules/recruitment/application-delete-actions";
import { inviteState } from "@/modules/people/invite-token";
import { adminGetApplication } from "@/modules/recruitment/applications-admin";
import { answerText } from "@/modules/recruitment/applications-csv";
import { STAGE_LABELS } from "@/modules/recruitment/stages";
import {
  ArchiveForm,
  InterviewForm,
  NoteForm,
  OfferForm,
  RatingForm,
  RevokeInviteForm,
  StageControl,
  TeamInviteForm,
} from "../application-forms";
import "../../inquiries/inquiries.css";
import "../applications.css";

export const metadata: Metadata = { title: "Application" };

const fmtBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

type Detail = NonNullable<Awaited<ReturnType<typeof adminGetApplication>>>;

function eventText(e: Detail["events"][number]["e"]): string {
  const d = (e.data ?? {}) as Record<string, unknown>;
  switch (e.type) {
    case "applied":
      return d.via === "general" ? "Applied (general application)" : "Applied";
    case "stage":
      return `${e.fromStage ? STAGE_LABELS[e.fromStage] : "?"} → ${e.toStage ? STAGE_LABELS[e.toStage] : "?"}`;
    case "note":
      return "Note added";
    case "rating":
      return d.to ? `Rated ${d.to} of 5` : "Rating cleared";
    case "email":
      return `Email “${String(d.template)}”: ${String(d.status)}`;
    case "invite":
      return "Team invite sent";
    case "invite_revoked":
      return "Team invite revoked";
    case "invite_accepted":
      return "Invite accepted: joined the team (profile waiting for approval)";
    default:
      return e.type;
  }
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const restored = (await searchParams).restored === "1";
  const { db } = await requireAdmin(`/admin/applications/${id}`);
  const d = await adminGetApplication(db, id);
  if (!d) notFound();
  const { app, files, events, notes, invites, job } = d;
  const answers = (app.answers ?? []).map((a) => ({ a, text: answerText(a) }));
  const openInvite = invites.find((i) => inviteState(i) === "open");
  const accepted = invites.find((i) => i.acceptedAt);

  return (
    <>
      <PageHead title={app.name} lead={`${app.ref} · ${app.jobTitle} · applied ${fmtDate(app.createdAt, true)}`}>
        <Link className="btn bs a-btn" href="/admin/applications">
          Back to applications
        </Link>
      </PageHead>
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-labelledby="ap-answers">
            <div className="a-card-h">
              <h2 id="ap-answers">Answers</h2>
            </div>
            <dl className="a-dl">
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${app.email}?subject=${encodeURIComponent(`Your application ${app.ref}`)}`}>{app.email}</a>
              </dd>
              {answers.map(({ a, text }) => (
                <div key={a.key} style={{ display: "contents" }}>
                  <dt>{a.label}</dt>
                  <dd>
                    {a.type === "file" ? (
                      (() => {
                        const own = files.filter((f) => f.fieldKey === a.key);
                        return own.length ? (
                          <ul className="a-files">
                            {own.map((f) => (
                              <li key={f.id}>
                                <a href={`/api/admin/applications/files/${f.id}`} target="_blank" rel="noopener noreferrer">
                                  {f.originalName || `${a.label}.${f.format ?? ""}`}
                                </a>{" "}
                                <span className="a-hint">
                                  {(f.format ?? "").toUpperCase()} · {fmtBytes(f.bytes)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="a-hint">No file</span>
                        );
                      })()
                    ) : a.type === "url" && text ? (
                      <a href={text} target="_blank" rel="noopener noreferrer nofollow">
                        {text}
                      </a>
                    ) : text ? (
                      <span style={{ whiteSpace: "pre-wrap" }}>{text}</span>
                    ) : (
                      <span className="a-hint">No answer</span>
                    )}
                  </dd>
                </div>
              ))}
              <dt>Privacy notice</dt>
              <dd>{app.consentAt ? `Agreed ${fmtDate(app.consentAt, true)}` : "Not recorded"}</dd>
            </dl>
            {files.length ? (
              <p className="a-hint" style={{ margin: 0, padding: "0 24px 20px" }}>
                Files are private. Each link opens a copy that expires after five minutes, and the view is logged.
              </p>
            ) : null}
          </section>

          <section className="a-card" aria-labelledby="ap-notes">
            <div className="a-card-h">
              <h2 id="ap-notes">Notes</h2>
              <span className="a-hint">{notes.length}</span>
            </div>
            {notes.length ? (
              <ol className="a-notes">
                {notes.map(({ n, author }) => (
                  <li key={n.id}>
                    <span className="a-hint">
                      {author || "Removed user"} · {fmtDate(n.createdAt, true)}
                    </span>
                    <p>{n.body}</p>
                  </li>
                ))}
              </ol>
            ) : null}
            <div className="a-card-b" style={notes.length ? { borderTop: "1px solid var(--line)" } : undefined}>
              <NoteForm id={app.id} />
            </div>
          </section>

          <section className="a-card" aria-labelledby="ap-timeline">
            <div className="a-card-h">
              <h2 id="ap-timeline">Timeline</h2>
            </div>
            <ol className="a-timeline">
              {events.map(({ e, actor }) => (
                <li key={e.id}>
                  {eventText(e)}
                  <span className="a-hint">
                    {fmtDate(e.createdAt, true)}
                    {actor ? ` · ${actor}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="a-stack a-side-panel">
          <aside className="a-card" aria-labelledby="ap-stage">
            <div className="a-card-h">
              <h2 id="ap-stage">Stage</h2>
              <span className="a-pill" data-tone={app.stage === "hired" ? "ok" : app.stage === "rejected" ? "danger" : "accent"}>
                {STAGE_LABELS[app.stage]}
              </span>
            </div>
            <div className="a-card-b a-stack" style={{ gap: 16 }}>
              <StageControl id={app.id} stage={app.stage} previous={app.previousStage} />
              <p className="a-hint" style={{ margin: 0 }}>
                In this stage since {fmtDate(app.stageChangedAt, true)}
              </p>
            </div>
          </aside>

          <aside className="a-card" aria-labelledby="ap-rating">
            <div className="a-card-h">
              <h2 id="ap-rating">Rating</h2>
            </div>
            <div className="a-card-b">
              <RatingForm id={app.id} rating={app.rating} />
            </div>
          </aside>

          {app.stage === "interview" ? (
            <aside className="a-card" aria-labelledby="ap-interview">
              <div className="a-card-h">
                <h2 id="ap-interview">Interview invite</h2>
              </div>
              <div className="a-card-b">
                <InterviewForm id={app.id} />
              </div>
            </aside>
          ) : null}

          {app.stage === "offer" ? (
            <aside className="a-card" aria-labelledby="ap-offer">
              <div className="a-card-h">
                <h2 id="ap-offer">Offer</h2>
              </div>
              <div className="a-card-b">
                <OfferForm id={app.id} />
              </div>
            </aside>
          ) : null}

          {app.stage === "hired" ? (
            <aside className="a-card" aria-labelledby="ap-invite">
              <div className="a-card-h">
                <h2 id="ap-invite">Team invite</h2>
              </div>
              <div className="a-card-b a-stack" style={{ gap: 14 }}>
                {accepted ? (
                  <p style={{ margin: 0 }}>
                    Joined {fmtDate(accepted.acceptedAt, true)}.{" "}
                    {accepted.personId ? <Link href={`/admin/people/${accepted.personId}`}>Review their profile</Link> : null}
                  </p>
                ) : (
                  <>
                    {openInvite ? (
                      <div className="a-stack" style={{ gap: 8 }}>
                        <p className="a-hint" style={{ margin: 0 }}>
                          Invite sent {fmtDate(openInvite.createdAt, true)} to {openInvite.email}. Expires {fmtDate(openInvite.expiresAt, true)}.{" "}
                          {openInvite.personId ? <Link href={`/admin/people/${openInvite.personId}`}>Their team record</Link> : null}
                        </p>
                        <RevokeInviteForm inviteId={openInvite.id} />
                      </div>
                    ) : null}
                    <TeamInviteForm id={app.id} role={job?.title ?? app.jobTitle} resend={Boolean(openInvite) || invites.length > 0} />
                  </>
                )}
              </div>
            </aside>
          ) : null}

          <aside className="a-card" aria-labelledby="ap-role">
            <div className="a-card-h">
              <h2 id="ap-role">Role</h2>
            </div>
            <div className="a-card-b a-stack" style={{ gap: 12 }}>
              {job ? (
                <Link href={`/admin/jobs/${job.id}`}>{job.title}</Link>
              ) : (
                <span>{app.jobTitle}</span>
              )}
              {restored && !app.archivedAt ? (
                <p className="a-banner" role="status" data-tone="ok" style={{ margin: 0 }}>
                  Restored. It is back in the list.
                </p>
              ) : null}
              {app.archivedAt ? (
                <>
                  <p className="a-hint" style={{ margin: 0 }}>
                    Archived {fmtDate(app.archivedAt, true)}. It is out of the pipeline.
                  </p>
                  <RestoreApplicationButton action={restoreApplication.bind(null, app.id)} label="Restore to the pipeline" />
                </>
              ) : (
                <ArchiveForm id={app.id} />
              )}
            </div>
          </aside>
          {app.archivedAt ? (
            <DangerZone
              action={deleteApplication.bind(null, app.id)}
              confirm={`Delete ${app.name}'s application (${app.ref}) for good? Answers, notes, history and uploaded files are removed. This can't be undone.`}
              hint="Removes the answers, notes, history and uploaded files (CV, portfolio). The audit log keeps a record that it was deleted."
            />
          ) : null}
        </div>
      </div>
    </>
  );
}
