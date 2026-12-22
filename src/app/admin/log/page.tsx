import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHead, StatusFilter, fmtDate } from "@/components/admin/ui";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { getSampleSwitches } from "@/modules/samples/live";
import { LiveStatusPill, ReplaceSampleLink, SampleTag } from "@/components/admin/samples";
import { adminCountLogPosts, adminListLogPosts } from "@/modules/log/admin";
import { LOG_KIND_LABELS } from "@/modules/log/types";

export const metadata: Metadata = { title: "LogBook" };

const excerpt = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/log");
  const sp = await searchParams;
  const status = CONTENT_STATUSES.includes(sp.status as ContentStatus) ? (sp.status as ContentStatus) : undefined;
  const [rows, counts, { showSamples }] = await Promise.all([adminListLogPosts(db, status), adminCountLogPosts(db), getSampleSwitches(db)]);
  return (
    <>
      <PageHead title="LogBook" lead="Photos, clips, notes and voice memos on /log, newest first. Publishing updates the public pages.">
        <Link className="btn bp a-btn" href="/admin/log/new">
          New post
        </Link>
      </PageHead>
      <div className="a-filters">
        <StatusFilter base="/admin/log" current={status ?? "all"} options={CONTENT_STATUSES} counts={counts} />
      </div>
      <section className="a-card" aria-label="LogBook posts">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Post</th>
                  <th>Type</th>
                  <th>Posted</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/log/${r.id}`}>{r.title || excerpt(r.caption) || "Untitled"}</Link>
                      {r.sample ? (
                        <>
                          <SampleTag />
                          <ReplaceSampleLink href={`/admin/log/${r.id}`} />
                        </>
                      ) : null}
                      <span className="a-sub">
                        /log/{r.slug}
                        {r.featured ? " · Featured" : ""}
                      </span>
                    </td>
                    <td>{LOG_KIND_LABELS[r.type]}</td>
                    <td>{fmtDate(r.postedAt)}</td>
                    <td>
                      <LiveStatusPill status={r.status} sample={r.sample} showSamples={showSamples} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/log/new" cta="New post">
            No posts{status ? ` with status “${status}”` : ""} yet.
          </EmptyState>
        )}
      </section>
    </>
  );
}
