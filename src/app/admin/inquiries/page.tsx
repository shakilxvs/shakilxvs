import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHead, StatusPill, fmtDate, statusLabel, ListCapNote } from "@/components/admin/ui";
import { INQUIRY_STATUSES } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { adminCountInquiries, adminListInquiries, type InquiryStatus } from "@/modules/inquiries/admin";

export const metadata: Metadata = { title: "Inquiries" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/inquiries");
  const sp = await searchParams;
  const archived = one(sp.view) === "archived";
  const rawStatus = one(sp.status);
  const status = !archived && INQUIRY_STATUSES.includes(rawStatus as InquiryStatus) ? (rawStatus as InquiryStatus) : undefined;
  const q = one(sp.q).trim().slice(0, 80);

  const [rows, counts] = await Promise.all([adminListInquiries(db, { status, archived, q }), adminCountInquiries(db)]);
  const openTotal = Object.values(counts.open).reduce((a, b) => a + b, 0);

  const href = (p: { status?: string; view?: string }) => {
    const u = new URLSearchParams();
    if (p.status) u.set("status", p.status);
    if (p.view) u.set("view", p.view);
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
        lead="Briefs from the contact form, newest first. Move each one along the pipeline and keep private notes."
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
        <form role="search" action="/admin/inquiries" style={{ display: "flex", gap: 8, flex: "1 1 280px" }}>
          {status ? <input type="hidden" name="status" value={status} /> : null}
          {archived ? <input type="hidden" name="view" value="archived" /> : null}
          <input
            className="input"
            type="search"
            name="q"
            defaultValue={q}
            aria-label="Search inquiries"
            placeholder="Name, email, company or reference"
            maxLength={80}
            style={{ flex: 1, minWidth: 0 }}
          />
          <button type="submit" className="btn bs a-btn">
            Search
          </button>
        </form>
      </div>
      <ListCapNote shown={rows.length} />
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
                    <td>{statusLabel(r.type)}</td>
                    <td>
                      <StatusPill status={r.status} />
                    </td>
                    <td>{fmtDate(r.createdAt, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState>
            {q
              ? `Nothing matches “${q}”.`
              : archived
                ? "No archived inquiries."
                : status
                  ? `No open inquiries with status “${statusLabel(status)}”.`
                  : "No inquiries yet. Briefs sent from the contact page land here."}
          </EmptyState>
        )}
      </section>
    </>
  );
}
