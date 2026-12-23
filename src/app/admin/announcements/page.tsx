import type { Metadata } from "next";
import { EmptyState, PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { listAnnouncements, listArchivedAnnouncements } from "@/modules/people/hub";
import { AnnouncementForm, ArchiveAnnouncement, ArchivedAnnouncementActions } from "./announcement-forms";
import "../inquiries/inquiries.css";

export const metadata: Metadata = { title: "Announcements" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/announcements");
  const [rows, archived] = await Promise.all([listAnnouncements(db, 50), listArchivedAnnouncements(db)]);
  return (
    <>
      <PageHead title="Announcements" lead="Short notes for the team. They show on everyone's team hub, newest first." />
      <div className="a-editor">
        <section className="a-card" aria-labelledby="an-list">
          <div className="a-card-h">
            <h2 id="an-list">On the hub</h2>
            <span className="a-hint">{rows.length}</span>
          </div>
          {rows.length ? (
            <ol className="a-notes">
              {rows.map((r) => (
                <li key={r.id} style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span className="a-hint">{fmtDate(r.publishedAt, true)}</span>
                    <p style={{ fontWeight: 600 }}>{r.title}</p>
                    {r.body ? <p>{r.body}</p> : null}
                  </div>
                  <ArchiveAnnouncement id={r.id} />
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState icon="megaphone">Nothing posted yet. What you post here shows on every team member&apos;s hub.</EmptyState>
          )}
          {archived.length ? (
            <>
              <div className="a-card-h">
                <h2 id="an-archived">Archived</h2>
                <span className="a-hint">{archived.length}</span>
              </div>
              <ol className="a-notes" aria-labelledby="an-archived">
                {archived.map((r) => (
                  <li key={r.id} style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span className="a-hint">Archived {fmtDate(r.archivedAt!, true)}</span>
                      <p style={{ fontWeight: 600 }}>{r.title}</p>
                    </div>
                    <ArchivedAnnouncementActions id={r.id} />
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </section>
        <aside className="a-card a-side-panel" aria-labelledby="an-new">
          <div className="a-card-h">
            <h2 id="an-new">New announcement</h2>
          </div>
          <AnnouncementForm />
        </aside>
      </div>
    </>
  );
}
