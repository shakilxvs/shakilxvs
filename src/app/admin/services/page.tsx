import type { Metadata } from "next";
import Link from "next/link";
import { Reorder } from "@/components/admin/reorder";
import { EmptyState, PageHead, StatusFilter, StatusPill, fmtDate } from "@/components/admin/ui";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { adminCountServices, adminListServices } from "@/modules/services/admin";
import { moveService } from "@/modules/services/admin-actions";

export const metadata: Metadata = { title: "Services" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/services");
  const sp = await searchParams;
  const status = CONTENT_STATUSES.includes(sp.status as ContentStatus) ? (sp.status as ContentStatus) : undefined;
  const [rows, counts] = await Promise.all([adminListServices(db, status), adminCountServices(db)]);
  return (
    <>
      <PageHead title="Services" lead="The practices on /services, in this order. Publishing updates the public pages.">
        <Link className="btn bp a-btn" href="/admin/services/new">
          New service
        </Link>
      </PageHead>
      <div className="a-filters">
        <StatusFilter base="/admin/services" current={status ?? "all"} options={CONTENT_STATUSES} counts={counts} />
      </div>
      <section className="a-card" aria-label="Services">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-num-col">Order</th>
                  <th>Service</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id}>
                    <td className="a-num-col">
                      {status ? (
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
                    <td>{fmtDate(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/services/new" cta="New service">
            No services{status ? ` with status “${status}”` : ""} yet.
          </EmptyState>
        )}
      </section>
    </>
  );
}
