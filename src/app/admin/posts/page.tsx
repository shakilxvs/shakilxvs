import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHead, StatusFilter, StatusPill, fmtDate } from "@/components/admin/ui";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { adminCountPosts, adminListPosts } from "@/modules/blog/admin";
import { adminPracticeOptions } from "@/modules/projects/admin";

export const metadata: Metadata = { title: "Insights" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/posts");
  const sp = await searchParams;
  const status = CONTENT_STATUSES.includes(sp.status as ContentStatus) ? (sp.status as ContentStatus) : undefined;
  const [rows, counts, practices] = await Promise.all([adminListPosts(db, status), adminCountPosts(db), adminPracticeOptions(db)]);
  const practiceName = new Map(practices.map((p) => [p.value, p.label]));
  return (
    <>
      <PageHead title="Insights" lead="Articles on /insights, newest first by publish date. Publishing updates the public pages.">
        <Link className="btn bp a-btn" href="/admin/posts/new">
          New insight
        </Link>
      </PageHead>
      <div className="a-filters">
        <StatusFilter base="/admin/posts" current={status ?? "all"} options={CONTENT_STATUSES} counts={counts} />
      </div>
      <section className="a-card" aria-label="Insights">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Insight</th>
                  <th>Topic</th>
                  <th>Published on</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/posts/${r.id}`}>{r.title}</Link>
                      <span className="a-sub">/insights/{r.slug}</span>
                    </td>
                    <td>{practiceName.get(r.practice) ?? r.practice}</td>
                    <td>{r.publishedOn ? fmtDate(r.publishedOn) : <span className="a-hint">Not set</span>}</td>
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
          <EmptyState href="/admin/posts/new" cta="New insight">
            No insights{status ? ` with status “${status}”` : ""} yet.
          </EmptyState>
        )}
      </section>
    </>
  );
}
