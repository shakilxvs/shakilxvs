import type { Metadata } from "next";
import Link from "next/link";
import { Reorder } from "@/components/admin/reorder";
import { DeletedNote, EmptyState, ListSearch, PageHead, StatusFilter, StatusPill, fmtDate } from "@/components/admin/ui";
import { AllCheck, BulkList, RowCheck } from "@/components/admin/records";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { matchesQuery } from "@/modules/admin/records";
import { adminCountServices, adminListServices } from "@/modules/services/admin";
import { moveService } from "@/modules/services/admin-actions";

export const metadata: Metadata = { title: "Services" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/services");
  const sp = await searchParams;
  const status = CONTENT_STATUSES.includes(sp.status as ContentStatus) ? (sp.status as ContentStatus) : undefined;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [allRows, counts] = await Promise.all([adminListServices(db, status), adminCountServices(db)]);
  const rows = allRows.filter((r) => matchesQuery(q, r.name, r.slug, r.category));
  return (
    <>
      <PageHead title="Services" lead="The practices on /services, in this order. Publishing updates the public pages.">
        <Link className="btn bp a-btn" href="/admin/services/new">
          New service
        </Link>
      </PageHead>
      <div className="a-filters">
        <StatusFilter base="/admin/services" current={status ?? "all"} options={CONTENT_STATUSES} counts={counts} />
        <ListSearch base="/admin/services" q={q} status={status} label="Search services" placeholder="Name or slug" />
      </div>
      <DeletedNote show={sp.deleted === "1"} />
      <BulkList kind="service" noun="service" nouns="services" />
      <section className="a-card" aria-label="Services">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-check-col">
                    <AllCheck kind="service" />
                  </th>
                  <th className="a-num-col">Order</th>
                  <th>Service</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id}>
                    <td className="a-check-col">
                      <RowCheck kind="service" id={r.id} label={r.name || r.slug} />
                    </td>
                    <td className="a-num-col">
                      {status || q ? (
                        r.sortOrder
                      ) : (
                        <Reorder label={r.name} first={i === 0} last={i === rows.length - 1} move={moveService.bind(null, r.id)} />
                      )}
                    </td>
                    <td>
                      <Link href={`/admin/services/${r.id}`}>{r.name}</Link>
                      <span className="a-sub">/services/{r.slug}</span>
                    </td>
                    <td>
                      <StatusPill status={r.status} />
                    </td>
                    <td className="a-when">{fmtDate(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={q ? "search" : status ? "filter" : "layers"} href={q ? (status ? `/admin/services?status=${status}` : "/admin/services") : undefined} cta="Clear search">
            {q ? `No services match “${q}”.` : status ? `No services with status “${status}”.` : "No services yet. Published services are listed on the Services page."}
          </EmptyState>
        )}
      </section>
    </>
  );
}
