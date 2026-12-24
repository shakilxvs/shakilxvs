import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DangerZone } from "@/components/admin/records";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { deleteContact } from "@/modules/contacts/admin-actions";
import { adminGetContact, contactActivity } from "@/modules/contacts/admin";
import { ContactForm } from "../contact-form";
import { sourceLabel } from "@/modules/contacts/rules";
import { HoldMark, TypePill } from "../contacts-client";
import "../contacts.css";
import "../../inquiries/inquiries.css";

export const metadata: Metadata = { title: "Contact" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: PageProps<"/admin/contacts/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { db } = await requireAdmin(`/admin/contacts/${id}`);
  const c = await adminGetContact(db, id);
  if (!c) notFound();
  const activity = await contactActivity(db, c.email);

  return (
    <>
      <PageHead title={c.name || c.email} lead={c.name ? c.email : undefined}>
        <Link className="btn bs a-btn" href="/admin/contacts">
          All contacts
        </Link>
        <Link className="btn bp a-btn" href={`/admin/email/compose?to=${encodeURIComponent(c.email)}`}>
          Send email
        </Link>
      </PageHead>
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card" aria-labelledby="ct-edit">
            <div className="a-card-h">
              <h2 id="ct-edit">Details</h2>
              <span className="ct-type">
                <TypePill type={c.type} />
                {c.klaviyoHold ? <HoldMark /> : null}
              </span>
            </div>
            <ContactForm c={{ id: c.id, name: c.name, phone: c.phone, type: c.type, notes: c.notes, typeLockedByOwner: c.typeLockedByOwner, klaviyoHold: c.klaviyoHold }} />
          </section>
          <section className="a-card" aria-labelledby="ct-act">
            <div className="a-card-h">
              <h2 id="ct-act">Activity</h2>
              <span className="a-hint">{activity.length}</span>
            </div>
            {activity.length ? (
              <ul className="ct-activity">
                {activity.map((a) => (
                  <li key={`${a.kind}-${a.href}-${a.label}`}>
                    <span className="ct-kind">{a.kind}</span>
                    <Link href={a.href}>{a.label}</Link>
                    <span className="a-sub">{a.detail.replace(/_/g, " ")}</span>
                    <span className="a-when">{fmtDate(a.at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="a-msg a-hint">Nothing else on the site under this email yet.</p>
            )}
          </section>
        </div>
        <aside className="a-stack">
          <section className="a-card" aria-labelledby="ct-about">
            <div className="a-card-h">
              <h2 id="ct-about">About</h2>
            </div>
            <dl className="a-dl ct-dl">
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${c.email}`}>{c.email}</a>
              </dd>
              <dt>First seen</dt>
              <dd>
                {fmtDate(c.createdAt)} · {sourceLabel(c.source)}
              </dd>
              <dt>Last seen</dt>
              <dd>{fmtDate(c.lastSeenAt)}</dd>
              <dt>Klaviyo</dt>
              <dd>{c.klaviyoHold ? "Admin only, kept out of Klaviyo" : "Syncs to Klaviyo"}</dd>
            </dl>
          </section>
          <DangerZone
            action={deleteContact.bind(null, c.id)}
            confirm="Delete this contact for good? They leave the email list. Their applications, inquiries, invoices and orders stay."
            label="Delete contact"
          />
        </aside>
      </div>
    </>
  );
}
