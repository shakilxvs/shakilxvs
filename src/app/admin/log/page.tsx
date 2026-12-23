import type { Metadata } from "next";
import Link from "next/link";
import { DeletedNote, EmptyState, ListSearch, PageHead, StatusFilter, fmtDate } from "@/components/admin/ui";
import { AllCheck, BulkList, RowCheck } from "@/components/admin/records";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { matchesQuery } from "@/modules/admin/records";
import { getSampleSwitches } from "@/modules/samples/live";
import { LiveStatusPill, SampleMarker } from "@/components/admin/samples";
import { adminCountLogPosts, adminListLogPosts } from "@/modules/log/admin";
import { LOG_KIND_LABELS } from "@/modules/log/types";

export const metadata: Metadata = { title: "LogBook" };

const excerpt = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/log");
  const sp = await searchParams;
  const status = CONTENT_STATUSES.includes(sp.status as ContentStatus) ? (sp.status as ContentStatus) : undefined;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [allRows, counts, { showSamples }] = await Promise.all([adminListLogPosts(db, status), adminCountLogPosts(db), getSampleSwitches(db)]);
  const rows = allRows.filter((r) => matchesQuery(q, r.title, r.slug, r.caption));
  return (
    <>
      <PageHead title="LogBook" lead="Photos, clips, notes and voice memos on /log, newest first. Publishing updates the public pages.">
        <Link className="btn bp a-btn" href="/admin/log/new">
          New post
        </Link>
      </PageHead>
      <div className="a-filters">
        <StatusFilter base="/admin/log" current={status ?? "all"} options={CONTENT_STATUSES} counts={counts} />
        <ListSearch base="/admin/log" q={q} status={status} label="Search LogBook entries" placeholder="Title, caption or slug" />
      </div>
      <DeletedNote show={sp.deleted === "1"} />
      <BulkList kind="log" noun="LogBook entry" nouns="LogBook entries" />
      <section className="a-card" aria-label="LogBook posts">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-check-col">
                    <AllCheck kind="log" />
                  </th>
                  <th>Post</th>
                  <th>Type</th>
                  <th>Posted</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="a-check-col">
                      <RowCheck kind="log" id={r.id} label={r.title || r.slug} />
                    </td>
                    <td>
                      <Link href={`/admin/log/${r.id}`}>{r.title || excerpt(r.caption) || "Untitled"}</Link>
                      {r.sample ? <SampleMarker href={`/admin/log/${r.id}`} /> : null}
                      <span className="a-sub">
                        /log/{r.slug}
                        {r.featured ? " · Featured" : ""}
                      </span>
                    </td>
                    <td>{LOG_KIND_LABELS[r.type]}</td>
                    <td className="a-when">{fmtDate(r.postedAt)}</td>
                    <td>
                      <LiveStatusPill status={r.status} sample={r.sample} showSamples={showSamples} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={q ? "search" : status ? "filter" : "notebook"} href={q ? (status ? `/admin/log?status=${status}` : "/admin/log") : undefined} cta="Clear search">
            {q ? `No posts match “${q}”.` : status ? `No posts with status “${status}”.` : "No LogBook posts yet. Short updates go here and show on the LogBook page."}
          </EmptyState>
        )}
      </section>
    </>
  );
}
