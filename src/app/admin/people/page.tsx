import type { Metadata } from "next";
import Link from "next/link";
import { Reorder } from "@/components/admin/reorder";
import { DeletedNote, EmptyState, PageHead, StatusFilter, StatusPill, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { getSampleSwitches } from "@/modules/samples/live";
import { LiveStatusPill, ReplaceSampleLink, SampleTag } from "@/components/admin/samples";
import { adminCountPeople, adminListPeople, type PersonStatus } from "@/modules/people/admin";
import { movePerson } from "@/modules/people/admin-actions";
import { STATUS_LABEL, STATUS_ORDER } from "@/modules/people/lifecycle";

export const metadata: Metadata = { title: "Team" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/people");
  const sp = await searchParams;
  const status = STATUS_ORDER.includes(sp.status as PersonStatus) ? (sp.status as PersonStatus) : undefined;
  const [rows, counts, { showSamples }] = await Promise.all([adminListPeople(db, status), adminCountPeople(db), getSampleSwitches(db)]);
  return (
    <>
      <PageHead title="Team" lead="The people on /team, in this order. Saving a visible profile updates the public pages.">
        <Link className="btn bp a-btn" href="/admin/people/invite">
          Invite member
        </Link>
        <Link className="btn bs a-btn" href="/admin/people/new">
          Add profile
        </Link>
      </PageHead>
      <div className="a-filters">
        <StatusFilter base="/admin/people" current={status ?? "all"} options={STATUS_ORDER} counts={counts} />
      </div>
      <DeletedNote show={sp.deleted === "1"} />
      <section className="a-card" aria-label="Team">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th className="a-num-col">Order</th>
                  <th>Person</th>
                  <th>Visibility</th>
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
                        <Reorder label={r.name} first={i === 0} last={i === rows.length - 1} move={movePerson.bind(null, r.id)} />
                      )}
                    </td>
                    <td>
                      <Link href={`/admin/people/${r.id}`}>{r.name}</Link>
                      {r.sample ? (
                        <>
                          <SampleTag />
                          <ReplaceSampleLink href={`/admin/people/${r.id}`} />
                        </>
                      ) : null}
                      <span className="a-sub">{[r.role, `/team/${r.handle}`].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td>
                      {r.sample && !showSamples && r.visibility === "public" ? (
                        <LiveStatusPill status="published" sample showSamples={false} />
                      ) : (
                        <StatusPill status={r.visibility} />
                      )}
                    </td>
                    <td>
                      <StatusPill status={r.status} label={STATUS_LABEL[r.status]} />
                      {r.suspendedAt ? (
                        <>
                          {" "}
                          <StatusPill status="suspended" />
                        </>
                      ) : null}
                    </td>
                    <td className="a-date">{fmtDate(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/people/new" cta="New team member">
            No team members{status ? ` with status “${status}”` : ""} yet.
          </EmptyState>
        )}
      </section>
    </>
  );
}
