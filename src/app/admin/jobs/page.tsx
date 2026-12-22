import type { Metadata } from "next";
import Link from "next/link";
import { Reorder } from "@/components/admin/reorder";
import { EmptyState, PageHead, StatusFilter, fmtDate } from "@/components/admin/ui";
import { JOB_STATUSES } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { getSampleSwitches } from "@/modules/samples/live";
import { LiveStatusPill, ReplaceSampleLink, SampleTag } from "@/components/admin/samples";
import { adminCountJobs, adminListJobs, type JobStatus } from "@/modules/recruitment/admin";
import { moveJob } from "@/modules/recruitment/admin-actions";
import { DEPARTMENTS } from "@/modules/recruitment/content";

export const metadata: Metadata = { title: "Careers" };

const deptName = (slug: string) => DEPARTMENTS.find((d) => d.slug === slug)?.name ?? slug;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/jobs");
  const sp = await searchParams;
  const status = JOB_STATUSES.includes(sp.status as JobStatus) ? (sp.status as JobStatus) : undefined;
  const [rows, counts, { showSamples }] = await Promise.all([adminListJobs(db, status), adminCountJobs(db), getSampleSwitches(db)]);
  return (
    <>
      <PageHead title="Careers" lead="Roles on /careers. Only published roles are listed there, newest first. Publishing updates the public pages.">
        <Link className="btn bp a-btn" href="/admin/jobs/new">
          New role
        </Link>
      </PageHead>
      <div className="a-filters">
        <StatusFilter base="/admin/jobs" current={status ?? "all"} options={JOB_STATUSES} counts={counts} />
      </div>
      <section className="a-card" aria-label="Roles">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-num-col">Order</th>
                  <th>Role</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Posted</th>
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
                        <Reorder label={r.title} first={i === 0} last={i === rows.length - 1} move={moveJob.bind(null, r.id)} />
                      )}
                    </td>
                    <td>
                      <Link href={`/admin/jobs/${r.id}`}>{r.title}</Link>
                      {r.sample ? (
                        <>
                          <SampleTag />
                          <ReplaceSampleLink href={`/admin/jobs/${r.id}`} />
                        </>
                      ) : null}
                      <span className="a-sub">/careers/{r.slug}</span>
                    </td>
                    <td>{deptName(r.department)}</td>
                    <td>
                      <LiveStatusPill status={r.status} sample={r.sample} showSamples={showSamples} />
                    </td>
                    <td>{fmtDate(r.postedOn)}</td>
                    <td>{fmtDate(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/jobs/new" cta="New role">
            No roles{status ? ` with status “${status.replace(/_/g, " ")}”` : ""} yet.
          </EmptyState>
        )}
      </section>
    </>
  );
}
