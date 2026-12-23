import type { Metadata } from "next";
import Link from "next/link";
import { Reorder } from "@/components/admin/reorder";
import { DeletedNote, EmptyState, ListSearch, PageHead, StatusFilter, StatusPill, fmtDate } from "@/components/admin/ui";
import { AllCheck, BulkList, RowCheck } from "@/components/admin/records";
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { matchesQuery } from "@/modules/admin/records";
import { adminCountProjects, adminListProjects, adminPracticeOptions } from "@/modules/projects/admin";
import { moveProject } from "@/modules/projects/admin-actions";

export const metadata: Metadata = { title: "Case studies" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/projects");
  const sp = await searchParams;
  const status = CONTENT_STATUSES.includes(sp.status as ContentStatus) ? (sp.status as ContentStatus) : undefined;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [allRows, counts, practices] = await Promise.all([adminListProjects(db, status), adminCountProjects(db), adminPracticeOptions(db)]);
  const rows = allRows.filter((r) => matchesQuery(q, r.title, r.slug, r.client));
  const practiceName = new Map(practices.map((p) => [p.value, p.label]));
  return (
    <>
      <PageHead title="Case studies" lead="The projects on /work, in this order. Publishing updates the public pages.">
        <Link className="btn bp a-btn" href="/admin/projects/new">
          New project
        </Link>
      </PageHead>
      <div className="a-filters">
        <StatusFilter base="/admin/projects" current={status ?? "all"} options={CONTENT_STATUSES} counts={counts} />
        <ListSearch base="/admin/projects" q={q} status={status} label="Search case studies" placeholder="Title, client or slug" />
      </div>
      <DeletedNote show={sp.deleted === "1"} />
      <BulkList kind="project" noun="case study" nouns="case studies" />
      <section className="a-card" aria-label="Projects">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-check-col">
                    <AllCheck kind="project" />
                  </th>
                  <th className="a-num-col">Order</th>
                  <th>Project</th>
                  <th>Practice</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id}>
                    <td className="a-check-col">
                      <RowCheck kind="project" id={r.id} label={r.title || r.slug} />
                    </td>
                    <td className="a-num-col">
                      {status || q ? (
                        r.sortOrder
                      ) : (
                        <Reorder label={r.title} first={i === 0} last={i === rows.length - 1} move={moveProject.bind(null, r.id)} />
                      )}
                    </td>
                    <td>
                      <Link href={`/admin/projects/${r.id}`}>{r.title}</Link>
                      <span className="a-sub">/work/{r.slug}</span>
                      {r.featured || r.needsReview ? (
                        <span className="a-flags">
                          {r.featured ? <span className="a-pill" data-tone="accent">Featured</span> : null}
                          {r.needsReview ? <span className="a-pill" data-tone="warn">Needs review</span> : null}
                        </span>
                      ) : null}
                    </td>
                    <td>{practiceName.get(r.practice) ?? r.practice}</td>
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
          <EmptyState icon={q ? "search" : status ? "filter" : "briefcase"} href={q ? (status ? `/admin/projects?status=${status}` : "/admin/projects") : undefined} cta="Clear search">
            {q ? `No case studies match “${q}”.` : status ? `No case studies with status “${status}”.` : "No case studies yet. Each one becomes a page under Work once it is published."}
          </EmptyState>
        )}
      </section>
    </>
  );
}
