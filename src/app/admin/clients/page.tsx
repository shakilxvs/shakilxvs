import type { Metadata } from "next";
import Link from "next/link";
import { DeletedNote, EmptyState, PageHead, fmtDate, ListCapNote } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { listClients } from "@/modules/payments/queries";

export const metadata: Metadata = { title: "Clients" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/clients");
  const sp = await searchParams;
  const archived = one(sp.view) === "archived";
  const q = one(sp.q).trim().slice(0, 80);
  const rows = await listClients(db, { q, archived });

  return (
    <>
      <PageHead title="Clients" lead="Who you bill. Each invoice belongs to one client.">
        <Link className="btn bs a-btn" href="/admin/payments">
          Invoices and payments
        </Link>
        <Link className="btn bp a-btn" href="/admin/clients/new">
          New client
        </Link>
      </PageHead>
      <div className="a-filters">
        <nav className="seg" aria-label="Filter clients">
          <Link className="sg" href="/admin/clients" aria-current={!archived ? "page" : undefined} style={{ textDecoration: "none" }}>
            Active
          </Link>
          <Link className="sg" href="/admin/clients?view=archived" aria-current={archived ? "page" : undefined} style={{ textDecoration: "none" }}>
            Archived
          </Link>
        </nav>
        <form role="search" action="/admin/clients" style={{ display: "flex", gap: 8, flex: "1 1 260px" }}>
          {archived ? <input type="hidden" name="view" value="archived" /> : null}
          <input className="input" type="search" name="q" defaultValue={q} aria-label="Search clients" placeholder="Name, company or email" maxLength={80} style={{ flex: 1, minWidth: 0 }} />
          <button type="submit" className="btn bs a-btn">
            Search
          </button>
        </form>
      </div>
      <ListCapNote shown={rows.length} />
      <DeletedNote show={sp.deleted === "1"} />
      <section className="a-card" aria-label="Clients">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Email</th>
                  <th>Invoices</th>
                  <th>Open</th>
                  <th>Added</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/clients/${r.id}`}>{r.name}</Link>
                      {r.company ? <span className="a-sub">{r.company}</span> : null}
                    </td>
                    <td>{r.email}</td>
                    <td>{Number(r.invoices)}</td>
                    <td>{Number(r.open)}</td>
                    <td className="a-when">{fmtDate(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={q ? "search" : "building"} href={q ? (archived ? "/admin/clients?view=archived" : "/admin/clients") : undefined} cta="Clear search">
            {q ? `No clients match “${q}”.` : archived ? "No archived clients." : "No clients yet. Add one before you send their first invoice."}
          </EmptyState>
        )}
      </section>
    </>
  );
}
