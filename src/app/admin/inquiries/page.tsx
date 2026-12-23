import type { Metadata } from "next";
import Link from "next/link";
import { DeletedNote, EmptyState, PageHead, StatusPill, fmtDate, statusLabel, ListCapNote } from "@/components/admin/ui";
import { INQUIRY_STATUSES, INQUIRY_TYPES } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { adminCountInquiries, adminListInquiries, type InquiryStatus, type InquiryType } from "@/modules/inquiries/admin";
import { inquiryTypeLabel } from "@/modules/inquiries/routes";

export const metadata: Metadata = { title: "Inquiries" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/inquiries");
  const sp = await searchParams;
  const archived = one(sp.view) === "archived";
  const rawStatus = one(sp.status);
  const status = !archived && INQUIRY_STATUSES.includes(rawStatus as InquiryStatus) ? (rawStatus as InquiryStatus) : undefined;
  const rawType = one(sp.type);
  const type = INQUIRY_TYPES.includes(rawType as InquiryType) ? (rawType as InquiryType) : undefined;
  const q = one(sp.q).trim().slice(0, 80);

  const [rows, counts] = await Promise.all([adminListInquiries(db, { status, type, archived, q }), adminCountInquiries(db)]);
  const openTotal = Object.values(counts.open).reduce((a, b) => a + b, 0);

  const href = (p: { status?: string; view?: string }) => {
    const u = new URLSearchParams();
    if (p.status) u.set("status", p.status);
    if (p.view) u.set("view", p.view);
    if (type) u.set("type", type);
    if (q) u.set("q", q);
    const s = u.toString();
    return s ? `/admin/inquiries?${s}` : "/admin/inquiries";
  };
  const current = archived ? "archived" : (status ?? "all");
  const tabs = [
    { key: "all", label: "All open", n: openTotal, href: href({}) },
    ...INQUIRY_STATUSES.map((s) => ({
      key: s,
      label: statusLabel(s),
      n: counts.open[s] ?? 0,
      href: href({ status: s }),
    })),
    {
      key: "archived",
      label: "Archived",
      n: counts.archived,
      href: href({ view: "archived" }),
    },
  ];

  return (
    <>
      <PageHead
        title="Inquiries"
        lead="Messages from every contact route (project briefs, partnerships, consultations, support), newest first. Move each one along the pipeline and keep private notes."
      />
      <div className="a-filters">
        <nav className="seg" aria-label="Filter inquiries">
          {tabs.map((t) => (
            <Link
              key={t.key}
              className="sg"
              href={t.href}
              aria-current={current === t.key ? "page" : undefined}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                textDecoration: "none",
              }}
            >
              {t.label}
              <span className="a-hint">{t.n}</span>
            </Link>
          ))}
        </nav>
        <form role="search" action="/admin/inquiries" style={{ display: "flex", flexWrap: "wrap", gap: 8, flex: "1 1 280px", minWidth: 0 }}>
          {status ? <input type="hidden" name="status" value={status} /> : null}
          {archived ? <input type="hidden" name="view" value="archived" /> : null}
          <select className="input" name="type" defaultValue={type ?? ""} aria-label="Inquiry type" style={{ flex: "1 1 160px", maxWidth: 240, minWidth: 0 }}>
            <option value="">All types</option>
            {INQUIRY_TYPES.map((t) => (
              <option key={t} value={t}>
                {inquiryTypeLabel(t)}
              </option>
            ))}
          </select>
          <input
            className="input"
            type="search"
            name="q"
            defaultValue={q}
            aria-label="Search inquiries"
            placeholder="Name, email, company or reference"
            maxLength={80}
            style={{ flex: "999 1 180px", minWidth: 0 }}
          />
          <button type="submit" className="btn bs a-btn">
            Filter
          </button>
        </form>
      </div>
      <ListCapNote shown={rows.length} />
      <DeletedNote show={one(sp.deleted) === "1"} />
      <section className="a-card" aria-label="Inquiries">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>From</th>
                  <th>Company</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Received</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/inquiries/${r.id}`}>{r.name}</Link>
                      <span className="a-sub">
                        {r.email} · {r.ref}
                      </span>
                    </td>
                    <td>{r.company || <span className="a-hint">None</span>}</td>
                    <td>{inquiryTypeLabel(r.type)}</td>
                    <td>
                      <StatusPill status={r.status} />
                    </td>
                    <td className="a-when">{fmtDate(r.createdAt, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={q ? "search" : type || status ? "filter" : "inbox"}>
            {q
              ? `No inquiries match “${q}”.`
              : type
                ? `No ${archived ? "archived" : "open"} inquiries of type “${inquiryTypeLabel(type)}”.`
              : archived
                ? "No archived inquiries."
                : status
                  ? `No open inquiries with status “${statusLabel(status)}”.`
                  : "No inquiries yet. Messages sent from the contact page land here."}
          </EmptyState>
        )}
      </section>
    </>
  );
}
