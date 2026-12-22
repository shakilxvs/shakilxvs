import type { Metadata } from "next";
import Link from "next/link";
import { Reorder } from "@/components/admin/reorder";
import { EmptyState, PageHead, StatusFilter, fmtDate } from "@/components/admin/ui";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { getSampleSwitches } from "@/modules/samples/live";
import { LiveStatusPill, ReplaceSampleLink, SampleTag } from "@/components/admin/samples";
import { adminCountDrops, adminListDrops } from "@/modules/shop/admin";
import { moveDrop } from "@/modules/shop/admin-actions";
import { dropNumber } from "@/modules/shop/display";
import { ShopTabs } from "../_components/shop-tabs";

export const metadata: Metadata = { title: "Drops" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/shop/drops");
  const sp = await searchParams;
  const status = CONTENT_STATUSES.includes(sp.status as ContentStatus) ? (sp.status as ContentStatus) : undefined;
  const [rows, counts, { showSamples }] = await Promise.all([adminListDrops(db, status), adminCountDrops(db), getSampleSwitches(db)]);
  return (
    <>
      <PageHead title="Drops" lead="Groups of products released together. The newest published Drop leads the shop's front page.">
        <Link className="btn bp a-btn" href="/admin/shop/drops/new">
          New Drop
        </Link>
      </PageHead>
      <ShopTabs current="Drops" />
      <div className="a-filters">
        <StatusFilter base="/admin/shop/drops" current={status ?? "all"} options={CONTENT_STATUSES} counts={counts} />
      </div>
      <section className="a-card" aria-label="Drops">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-num-col">Order</th>
                  <th>Drop</th>
                  <th>Products</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ d, products }, i) => (
                  <tr key={d.id}>
                    <td className="a-num-col">
                      {status ? d.sortOrder : <Reorder label={d.name} first={i === 0} last={i === rows.length - 1} move={moveDrop.bind(null, d.id)} />}
                    </td>
                    <td>
                      <Link href={`/admin/shop/drops/${d.id}`}>
                        {dropNumber(d.number)}: {d.name}
                      </Link>
                      {d.sample ? (
                        <>
                          <SampleTag />
                          <ReplaceSampleLink href={`/admin/shop/drops/${d.id}`} />
                        </>
                      ) : null}
                      <span className="a-sub">/shop/drops/{d.slug}</span>
                    </td>
                    <td>{products}</td>
                    <td>
                      <LiveStatusPill status={d.status} sample={d.sample} showSamples={showSamples} />
                    </td>
                    <td>{fmtDate(d.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/shop/drops/new" cta="New Drop">
            No Drops{status ? ` with status “${status}”` : ""} yet.
          </EmptyState>
        )}
      </section>
    </>
  );
}
