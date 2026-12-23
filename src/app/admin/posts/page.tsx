import type { Metadata } from "next";
import Link from "next/link";
import { DeletedNote, EmptyState, ListSearch, PageHead, StatusFilter, StatusPill, fmtDate } from "@/components/admin/ui";
import { AllCheck, BulkList, RowCheck } from "@/components/admin/records";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { matchesQuery } from "@/modules/admin/records";
import { adminCountPosts, adminListPosts } from "@/modules/blog/admin";
import { adminPracticeOptions } from "@/modules/projects/admin";

export const metadata: Metadata = { title: "Insights" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/posts");
  const sp = await searchParams;
  const status = CONTENT_STATUSES.includes(sp.status as ContentStatus) ? (sp.status as ContentStatus) : undefined;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [allRows, counts, practices] = await Promise.all([adminListPosts(db, status), adminCountPosts(db), adminPracticeOptions(db)]);
  const rows = allRows.filter((r) => matchesQuery(q, r.title, r.slug, r.excerpt));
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
        <ListSearch base="/admin/posts" q={q} status={status} label="Search insights" placeholder="Title or slug" />
      </div>
      <DeletedNote show={sp.deleted === "1"} />
      <BulkList kind="post" noun="insight" nouns="insights" />
      <section className="a-card" aria-label="Insights">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-check-col">
                    <AllCheck kind="post" />
                  </th>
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
                    <td className="a-check-col">
                      <RowCheck kind="post" id={r.id} label={r.title || r.slug} />
                    </td>
                    <td>
                      <Link href={`/admin/posts/${r.id}`}>{r.title}</Link>
                      <span className="a-sub">/insights/{r.slug}</span>
                    </td>
                    <td>{practiceName.get(r.practice) ?? r.practice}</td>
                    <td className="a-when">{r.publishedOn ? fmtDate(r.publishedOn) : <span className="a-hint">Not set</span>}</td>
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
          <EmptyState icon={q ? "search" : status ? "filter" : "page"} href={q ? (status ? `/admin/posts?status=${status}` : "/admin/posts") : undefined} cta="Clear search">
            {q ? `No insights match “${q}”.` : status ? `No insights with status “${status}”.` : "No insights yet. Written and published here, they appear on the Insights page."}
          </EmptyState>
        )}
      </section>
    </>
  );
}
