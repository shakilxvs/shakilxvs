import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead, StatusPill, fmtDate, statusLabel } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { PROJECT_TYPES, inquiryTypeLabel } from "@/modules/inquiries";
import { adminGetInquiry, adminListInquiryNotes } from "@/modules/inquiries/admin";
import { ArchiveControl, NoteForm, StatusControl } from "../inquiry-forms";
import { DangerZone } from "@/components/admin/records";
import { deleteInquiry } from "@/modules/inquiries/delete-actions";
import "../inquiries.css";

export const metadata: Metadata = { title: "Inquiry" };

const DETAIL_LABELS: Record<string, string> = {
  projectType: "Project type",
  scope: "Scope",
  budget: "Budget (USD)",
  timeline: "Start",
  deadline: "Deadline",
  subject: "Subject",
  partnershipType: "Kind of partnership",
  companyUrl: "Company website",
  topic: "Topic",
  stack: "Current stack",
  reference: "Reference",
  projectUrl: "Website or app",
  urgency: "Urgency",
  consent: "Privacy notice",
};

function detailValue(key: string, v: unknown): string {
  if (key === "projectType") return PROJECT_TYPES.find((t) => t.value === v)?.label ?? String(v);
  if (key === "consent") return v ? "Agreed" : "Not agreed";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.map(String).join(", ");
  if (v && typeof v === "object") return JSON.stringify(v);
  return String(v ?? "");
}

const humanize = (k: string) => statusLabel(k.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase());

/** The brief's details as label/value rows, known keys first, empty values left out. */
function detailRows(details: Record<string, unknown>) {
  const keys = [...Object.keys(DETAIL_LABELS).filter((k) => k in details), ...Object.keys(details).filter((k) => !(k in DETAIL_LABELS))];
  return keys
    .map((k) => ({
      key: k,
      label: DETAIL_LABELS[k] ?? humanize(k),
      value: detailValue(k, details[k]),
    }))
    .filter((r) => r.value !== "");
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/inquiries/${id}`);
  const r = await adminGetInquiry(db, id);
  if (!r) notFound();
  const notes = await adminListInquiryNotes(db, r.id);
  const rows = detailRows(r.details ?? {});
  const archived = Boolean(r.archivedAt);

  return (
    <>
      <PageHead title={r.name} lead={`${r.ref} · received ${fmtDate(r.createdAt, true)}${r.company ? ` · ${r.company}` : ""}`}>
        <Link className="btn bs a-btn" href={archived ? "/admin/inquiries?view=archived" : "/admin/inquiries"}>
          Back to inbox
        </Link>
        <Link className="btn bs a-btn" href={`/admin/clients/new?inquiry=${r.id}`}>
          Make client
        </Link>
      </PageHead>
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-labelledby="inq-msg">
            <div className="a-card-h">
              <h2 id="inq-msg">Message</h2>
            </div>
            {r.message ? <p className="a-msg">{r.message}</p> : <p className="a-msg a-hint">No message, only the brief below.</p>}
          </section>
          <section className="a-card" aria-labelledby="inq-brief">
            <div className="a-card-h">
              <h2 id="inq-brief">{r.type === "project" ? "Brief" : "Details"}</h2>
            </div>
            {rows.length ? (
              <dl className="a-dl">
                {rows.map((d) => (
                  <div key={d.key} style={{ display: "contents" }}>
                    <dt>{d.label}</dt>
                    <dd>{d.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="a-msg a-hint">No details.</p>
            )}
          </section>
          <section className="a-card" aria-labelledby="inq-notes">
            <div className="a-card-h">
              <h2 id="inq-notes">Notes</h2>
              <span className="a-hint">{notes.length}</span>
            </div>
            {notes.length ? (
              <ol className="a-notes">
                {notes.map((n) => (
                  <li key={n.id}>
                    <span className="a-hint">
                      {n.authorName || n.authorEmail || "Removed user"} · {fmtDate(n.createdAt, true)}
                    </span>
                    <p>{n.body}</p>
                  </li>
                ))}
              </ol>
            ) : null}
            <div className="a-card-b" style={notes.length ? { borderTop: "1px solid var(--line)" } : undefined}>
              <NoteForm id={r.id} />
            </div>
          </section>
        </div>
        <div className="a-stack a-side-panel">
          <aside className="a-card" aria-labelledby="inq-status">
            <div className="a-card-h">
              <h2 id="inq-status">Status</h2>
              <StatusPill status={archived ? "archived" : r.status} label={archived ? `Archived · ${statusLabel(r.status)}` : undefined} />
            </div>
            <div className="a-card-b a-stack" style={{ gap: 16 }}>
              <StatusControl key={`${r.status}-${r.updatedAt.toISOString()}`} id={r.id} status={r.status} />
              {r.statusChangedAt ? (
                <p className="a-hint" style={{ margin: 0 }}>
                  Status changed {fmtDate(r.statusChangedAt, true)}
                </p>
              ) : null}
              <ArchiveControl key={`a-${archived}`} id={r.id} archived={archived} />
            </div>
          </aside>
          <aside className="a-card" aria-labelledby="inq-contact">
            <div className="a-card-h">
              <h2 id="inq-contact">Contact</h2>
            </div>
            <dl className="a-dl" style={{ gridTemplateColumns: "1fr", gap: 2 }}>
              <dt>Name</dt>
              <dd style={{ marginBottom: 10 }}>{r.name}</dd>
              <dt>Email</dt>
              <dd style={{ marginBottom: 10 }}>
                <a href={`mailto:${r.email}?subject=${encodeURIComponent(`Re: your ${r.type === "project" ? "brief" : "message"} ${r.ref}`)}`}>{r.email}</a>
              </dd>
              {r.company ? (
                <>
                  <dt>Company</dt>
                  <dd style={{ marginBottom: 10 }}>{r.company}</dd>
                </>
              ) : null}
              <dt>Type</dt>
              <dd style={{ marginBottom: 10 }} data-inquiry-type={r.type}>
                {inquiryTypeLabel(r.type)}
              </dd>
              <dt>Source</dt>
              <dd>{r.source === "form" ? "Contact form" : statusLabel(r.source)}</dd>
            </dl>
          </aside>
          {archived ? (
            <DangerZone
              action={deleteInquiry.bind(null, r.id)}
              confirm={`Delete ${r.ref} from ${r.name} for good? Its notes go too. This can't be undone.`}
              hint="For spam or anything you don't need to keep. The audit log keeps a record that it was deleted."
            />
          ) : null}
        </div>
      </div>
    </>
  );
}
