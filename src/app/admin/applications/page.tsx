import type { Metadata } from "next";
import Link from "next/link";
import { Select } from "@/components/admin/controls/select";
import { DeletedNote, EmptyState, PageHead, fmtDate } from "@/components/admin/ui";
import { APPLICATION_STAGES, type ApplicationStage } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { adminCountApplications, adminJobOptions, adminListApplications, type ApplicationFilter } from "@/modules/recruitment/applications-admin";
import { BOARD_STAGES, STAGE_LABELS } from "@/modules/recruitment/stages";
import { TileMove } from "./application-forms";
import "../inquiries/inquiries.css";
import "./applications.css";

export const metadata: Metadata = { title: "Applications" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function href(sp: { view?: string; job?: string; stage?: string; q?: string; archived?: string }) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `/admin/applications?${s}` : "/admin/applications";
}

const Stars = ({ n }: { n: number | null }) =>
  n ? (
    <span className="a-stars" aria-label={`Rated ${n} of 5`}>
      {"★".repeat(n)}
      <span aria-hidden="true" style={{ opacity: 0.25 }}>
        {"★".repeat(5 - n)}
      </span>
    </span>
  ) : null;

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const { db } = await requireAdmin("/admin/applications");
  const sp = await searchParams;
  const archived = one(sp.archived) === "1";
  const view = !archived && one(sp.view) === "board" ? "board" : "list";
  const job = one(sp.job);
  const q = one(sp.q).slice(0, 80);
  const stageParam = one(sp.stage);
  const stage = APPLICATION_STAGES.includes(stageParam as ApplicationStage) ? (stageParam as ApplicationStage) : undefined;
  const filter: ApplicationFilter = { q, archived, ...(job === "general" ? { general: true } : job ? { jobId: job } : {}) };

  const [rows, counts, jobOptions] = await Promise.all([
    adminListApplications(db, { ...filter, stage: view === "board" ? undefined : stage }),
    adminCountApplications(db, filter),
    adminJobOptions(db),
  ]);
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const keep = { job, q };
  const csvParams = new URLSearchParams(Object.entries({ job, q, stage: view === "list" ? stage : undefined }).filter((e): e is [string, string] => Boolean(e[1])));
  const csv = `/api/admin/applications.csv${csvParams.size ? `?${csvParams}` : ""}`;

  return (
    <>
      <PageHead title="Applications" lead="Everyone who applied, by stage. Open one to read the answers, move it along and email the applicant.">
        <a className="btn bs a-btn" href={csv} download>
          Export CSV
        </a>
        <Link className="btn bs a-btn" href="/admin/forms">
          Application forms
        </Link>
      </PageHead>

      <div className="a-filters">
        <nav className="seg" aria-label="View">
          <Link className="sg" href={href({ ...keep, stage })} aria-current={view === "list" && !archived ? "page" : undefined}>
            List
          </Link>
          <Link className="sg" href={href({ ...keep, view: "board" })} aria-current={view === "board" ? "page" : undefined}>
            Board
          </Link>
          <Link className="sg" href={href({ ...keep, archived: "1" })} aria-current={archived ? "page" : undefined}>
            Archived
          </Link>
        </nav>
        <form className="a-search" action="/admin/applications" role="search" aria-label="Filter applications">
          {view === "board" ? <input type="hidden" name="view" value="board" /> : null}
          {archived ? <input type="hidden" name="archived" value="1" /> : null}
          {stage && view === "list" ? <input type="hidden" name="stage" value={stage} /> : null}
          <label className="a-sr" htmlFor="app-job">
            Role
          </label>
          <Select
            id="app-job"
            name="job"
            className="a-search-sel"
            defaultValue={job ?? ""}
            options={[{ value: "", label: "All roles" }, { value: "general", label: "General applications" }, ...jobOptions.map((j) => ({ value: j.id, label: j.title }))]}
          />
          <label className="a-sr" htmlFor="app-q">
            Search
          </label>
          <input id="app-q" className="input" type="search" name="q" defaultValue={q} placeholder="Name, email or AP- reference" />
          <button type="submit" className="btn bs a-btn">
            Filter
          </button>
        </form>
      </div>

      <DeletedNote show={one(sp.deleted) === "1"} />
      {archived ? (
        <p className="a-hint" style={{ margin: "0 0 12px" }}>
          Archived applications are kept out of the pipeline. Open one to restore it or delete it for good.
        </p>
      ) : null}
      {view === "list" && !archived ? (
        <div className="a-filters">
          <nav className="seg" aria-label="Filter by stage">
            <Link className="sg" href={href(keep)} aria-current={!stage ? "page" : undefined}>
              All <span className="a-hint">{total}</span>
            </Link>
            {APPLICATION_STAGES.map((s) => (
              <Link key={s} className="sg" href={href({ ...keep, stage: s })} aria-current={stage === s ? "page" : undefined}>
                {STAGE_LABELS[s]} <span className="a-hint">{counts[s] ?? 0}</span>
              </Link>
            ))}
          </nav>
        </div>
      ) : null}

      {view === "board" ? (
        <section className="a-board" aria-label="Pipeline board" tabIndex={0}>
          {BOARD_STAGES.map((s) => {
            const col = rows.filter((r) => r.stage === s);
            return (
              <section key={s} className="a-col" aria-labelledby={`col-${s}`}>
                <h2 id={`col-${s}`}>
                  {STAGE_LABELS[s]} <span className="a-hint">{col.length}</span>
                </h2>
                {col.length ? (
                  <ol>
                    {col.map((r) => (
                      <li key={r.id} className="a-tile">
                        <Link href={`/admin/applications/${r.id}`}>{r.name}</Link>
                        <span className="a-hint">
                          {r.jobTitle} · {r.ref}
                        </span>
                        <span className="a-hint">
                          Applied {fmtDate(r.createdAt)} <Stars n={r.rating} />
                        </span>
                        <TileMove id={r.id} name={r.name} stage={r.stage} />
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="a-hint" style={{ margin: 0 }}>
                    Nobody here.
                  </p>
                )}
              </section>
            );
          })}
        </section>
      ) : (
        <section className="a-card" aria-label="Applications">
          {rows.length ? (
            <div className="a-tbl-wrap">
              <table className="a-tbl">
                <thead>
                  <tr>
                    <th>Applicant</th>
                    <th>Role</th>
                    <th>Stage</th>
                    <th>Rating</th>
                    <th>Applied</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link href={`/admin/applications/${r.id}`}>{r.name}</Link>
                        <span className="a-sub">
                          {r.ref} · {r.email}
                        </span>
                      </td>
                      <td>{r.jobTitle}</td>
                      <td>
                        <span className="a-pill" data-tone={r.stage === "hired" ? "ok" : r.stage === "applied" ? "accent" : r.stage === "rejected" ? "danger" : undefined}>
                          {STAGE_LABELS[r.stage]}
                        </span>
                      </td>
                      <td>
                        <Stars n={r.rating} />
                      </td>
                      <td className="a-when">{fmtDate(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={total ? "filter" : "form"}>
              {total ? "No applications match these filters." : "No applications yet. They arrive here from the apply page on each open role."}
            </EmptyState>
          )}
        </section>
      )}
    </>
  );
}
