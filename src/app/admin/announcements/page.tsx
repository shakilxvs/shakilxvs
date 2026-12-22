import type { Metadata } from "next";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { listAnnouncements } from "@/modules/people/hub";
import { AnnouncementForm, ArchiveAnnouncement } from "./announcement-forms";
import "../inquiries/inquiries.css";

export const metadata: Metadata = { title: "Announcements" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/announcements");
  const rows = await listAnnouncements(db, 50);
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
            <p className="a-msg a-hint">Nothing posted yet.</p>
          )}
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
