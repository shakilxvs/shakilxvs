import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead, StatusPill } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { DangerZone } from "@/components/admin/records";
import { deleteClient } from "@/modules/payments/record-actions";
import { fmtDay } from "@/lib/format";
import { formatMoney } from "@/modules/payments/money";
import { asc } from "drizzle-orm";
import { projects } from "@/lib/db/schema";
import { getClient, inquiryOptions, listInvoices } from "@/modules/payments/queries";
import { STATUS_LABELS } from "@/modules/payments/status";
import { linkedProjectIds, portalStatus } from "@/modules/portal/invites";
import { ArchiveClient, ClientForm } from "../client-form";
import { PortalInviteForm, PortalProjectsForm, RemovePortalAccessForm, RevokePortalInviteForm } from "../portal-forms";
import "../../inquiries/inquiries.css";

export const metadata: Metadata = { title: "Client" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/clients/${id}`);
  const row = await getClient(db, id);
  if (!row) notFound();
  const c = row.client;
  const [invoices, options, portal, linked, allProjects] = await Promise.all([
    listInvoices(db, { clientId: c.id }),
    inquiryOptions(db),
    portalStatus(db, c.id),
    linkedProjectIds(db, c.id),
    db.select({ id: projects.id, title: projects.title, status: projects.status }).from(projects).orderBy(asc(projects.title)),
  ]);
  if (c.inquiryId && !options.some((o) => o.id === c.inquiryId) && row.inquiryRef) {
    options.push({ id: c.inquiryId, ref: row.inquiryRef, name: row.inquiryName ?? "", company: "", email: "" });
  }
  return (
    <>
      <PageHead title={c.name} lead={[c.company, c.email].filter(Boolean).join(" · ")}>
        <Link className="btn bs a-btn" href="/admin/clients">
          All clients
        </Link>
        {!c.archivedAt ? (
          <Link className="btn bp a-btn" href={`/admin/invoices/new?client=${c.id}`}>
            New invoice
          </Link>
        ) : null}
      </PageHead>
      {c.archivedAt ? (
        <p className="a-banner" data-tone="error" style={{ margin: "0 0 16px" }}>
          Archived. Restore the client to bill them again.
        </p>
      ) : null}
      <section className="a-card" aria-labelledby="cl-inv" style={{ marginBottom: 20 }}>
        <div className="a-card-h">
          <h2 id="cl-inv">Invoices</h2>
        </div>
        {invoices.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Amount</th>
                  <th>Due</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={r.status === "draft" ? `/admin/invoices/${r.id}` : `/admin/payments?inv=${r.id}`}>{r.number}</Link>
                      {r.title ? <span className="a-sub">{r.title}</span> : null}
                    </td>
                    <td>{formatMoney(r.totalMinor, r.currency)}</td>
                    <td>{fmtDay(r.dueDate)}</td>
                    <td>
                      <StatusPill status={r.status} label={STATUS_LABELS[r.status]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="a-msg a-hint">No invoices yet.</p>
        )}
      </section>
      <section className="a-card" aria-labelledby="cl-portal" style={{ marginBottom: 20 }}>
        <div className="a-card-h">
          <h2 id="cl-portal">Client portal</h2>
        </div>
        <div className="a-card-b a-stack">
          {portal.account ? (
            <p style={{ margin: 0 }}>
              Active: <strong>{portal.account.email}</strong> signs in by email link and sees this client&apos;s invoices and the projects below.
            </p>
          ) : portal.invite ? (
            <p style={{ margin: 0 }}>
              Invite sent to <strong>{portal.invite.email}</strong>. It works once, until {portal.invite.expiresAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" })}.
            </p>
          ) : (
            <p className="a-hint" style={{ margin: 0 }}>
              No portal access. An invite goes to the billing email ({c.email}) and lets them see their invoices, pay links and projects. No password is set.
            </p>
          )}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
            {!c.archivedAt ? <PortalInviteForm clientId={c.id} resend={Boolean(portal.invite || portal.account)} /> : null}
            {portal.invite ? <RevokePortalInviteForm inviteId={portal.invite.id} /> : null}
            {portal.account ? <RemovePortalAccessForm clientId={c.id} /> : null}
          </div>
          <PortalProjectsForm clientId={c.id} projects={allProjects} linked={linked} />
        </div>
      </section>
      <ClientForm
        inquiries={options.map((i) => ({ id: i.id, label: `${i.ref} · ${i.name}${i.company ? ` (${i.company})` : ""}` }))}
        v={{
          id: c.id,
          name: c.name,
          company: c.company,
          email: c.email,
          phone: c.phone,
          country: c.country,
          address: c.address,
          notes: c.notes,
          inquiryId: c.inquiryId ?? "",
        }}
      />
      <div style={{ maxWidth: 320, marginTop: 20 }}>
        <ArchiveClient id={c.id} archived={Boolean(c.archivedAt)} />
      </div>
      {c.archivedAt ? (
        <DangerZone
          action={deleteClient.bind(null, c.id)}
          confirm={`Delete ${c.name} for good? Their portal invite and project links go too. This can't be undone.`}
          blocked={invoices.length ? "This client has invoices, which are kept as financial records, so the client stays archived." : null}
        />
      ) : null}
    </>
  );
}
