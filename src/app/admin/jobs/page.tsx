import type { Metadata } from "next";
import Link from "next/link";
import { DeletedNote, EmptyState, ListSearch, PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { matchesQuery } from "@/modules/admin/records";
import { AllCheck, BulkList, RowCheck } from "@/components/admin/records";
import { adminListRoles } from "@/modules/recruitment/admin";
import { DEPARTMENTS } from "@/modules/recruitment/content";
import { ROLE_VIEW_LABELS, roleView, statusWords, type RoleView } from "@/modules/recruitment/role-status";
import { ReplaceSampleLink } from "@/components/admin/samples";
import { dhakaDay } from "@/lib/format";
import { getSampleSwitches } from "@/modules/samples/live";
import "./careers.css";

export const metadata: Metadata = { title: "Careers" };

const deptName = (slug: string) => DEPARTMENTS.find((d) => d.slug === slug)?.name ?? slug;

type View = Exclude<RoleView, "sample-hidden" | "expired"> | "all" | "samples";

const VIEWS: { id: View; label: string }[] = [
  { id: "all", label: "All" },
  { id: "live", label: "Open" },
  { id: "draft", label: "Draft" },
  { id: "closed", label: "Closed" },
  { id: "samples", label: "Samples" },
  { id: "archived", label: "Archived" },
];

const TONE: Record<RoleView, string | undefined> = { live: "ok", expired: "warn", "sample-hidden": "warn", draft: undefined, closed: undefined, archived: undefined };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/jobs");
  const sp = await searchParams;
  const [roles, { showSamples }] = await Promise.all([adminListRoles(db), getSampleSwitches(db)]);
  const today = dhakaDay();
  const rows = roles.map((r) => ({ ...r, view: roleView(r, showSamples, today) }));
  /** Which roles a filter shows. Samples are listed whatever their status (archived aside); Closed includes roles past their deadline. */
  const inView = (r: (typeof rows)[number], v: View) =>
    v === "all"
      ? r.view !== "archived"
      : v === "samples"
        ? r.sample && r.view !== "archived"
        : v === "closed"
          ? r.view === "closed" || r.view === "expired"
          : r.view === v;
  const counts: Record<string, number> = Object.fromEntries(VIEWS.map((v) => [v.id, rows.filter((r) => inView(r, v.id)).length]));
  counts["sample-hidden"] = rows.filter((r) => r.view === "sample-hidden").length;
  const current: View = VIEWS.some((v) => v.id === sp.view) ? (sp.view as View) : "all";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const shown = rows.filter((r) => inView(r, current) && matchesQuery(q, r.title, r.slug, r.department));
  const live = counts.live ?? 0;

  return (
    <>
      <PageHead
        title="Careers"
        lead={
          <>
            <strong className="cr-live">
              {live} {live === 1 ? "role" : "roles"} live on the site
            </strong>
            {counts["sample-hidden"] ? ` · ${counts["sample-hidden"]} sample ${counts["sample-hidden"] === 1 ? "role" : "roles"} hidden` : ""}
            {counts.draft ? ` · ${counts.draft} ${counts.draft === 1 ? "draft" : "drafts"}` : ""}. Open a role to edit its page, build its application form and see who applied.
          </>
        }
      >
        <Link className="btn bs a-btn" href="/admin/jobs/templates">
          Form templates
        </Link>
        <Link className="btn bp a-btn cr-new" href="/admin/jobs/new">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          New role
        </Link>
      </PageHead>

      <nav className="seg a-filters" aria-label="Show roles">
        {VIEWS.map((v) => (
          <Link
            key={v.id}
            className="sg"
            href={v.id === "all" ? "/admin/jobs" : `/admin/jobs?view=${v.id}`}
            aria-current={current === v.id ? "page" : undefined}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}
          >
            {v.label}
            <span className="a-hint">{counts[v.id]}</span>
          </Link>
        ))}
      </nav>
      <div className="a-filters">
        <ListSearch base="/admin/jobs" q={q} view={current === "all" ? undefined : current} label="Search roles" placeholder="Title, team or slug" />
        {shown.length ? (
          <label className="a-hint" style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
            <AllCheck kind="job" /> Select all
          </label>
        ) : null}
      </div>
      <DeletedNote show={sp.deleted === "1"} />
      <BulkList kind="job" noun="role" nouns="roles" actions={["archive", "restore", "delete"]} />

      <section className="a-card" aria-label="Roles">
        {shown.length ? (
          <ul className="cr-list">
            {shown.map((r) => {
              return (
                <li key={r.id} className="cr-row">
                  <div className="cr-main">
                    <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
                      <RowCheck kind="job" id={r.id} label={r.title} />
                      <Link href={`/admin/jobs/${r.id}`} className="cr-title">
                        {r.title}
                      </Link>
                    </span>
                    <span className="a-sub">
                      {deptName(r.department)} · /careers/{r.slug}
                    </span>
                    {r.sample ? (
                      <span className="cr-sample">
                        <span className="cr-badge" data-tone={r.view === "sample-hidden" ? "warn" : undefined}>
                          {r.view === "sample-hidden" ? "Sample, hidden on live site" : "Sample, shown while sample content is on"}
                        </span>
                        <ReplaceSampleLink href={`/admin/jobs/${r.id}`} />
                      </span>
                    ) : null}
                  </div>
                  <div className="cr-status">
                    <span className="a-pill" data-tone={TONE[r.view]}>
                      {r.view === "closed" ? statusWords(r.status) : ROLE_VIEW_LABELS[r.view]}
                    </span>
                    {r.validThrough ? <span className="a-hint">{r.view === "expired" ? "Closed" : "Until"} {fmtDate(r.validThrough)}</span> : null}
                  </div>
                  <Link href={`/admin/jobs/${r.id}?tab=applicants`} className="cr-apps">
                    <strong>{r.total}</strong>
                    <span>
                      {r.total === 1 ? "applicant" : "applicants"}
                      <span className="sr-only"> for {r.title}</span>
                    </span>
                    {r.fresh ? <span className="a-pill" data-tone="warn">{r.fresh} new</span> : null}
                  </Link>
                  <span className="cr-updated a-hint">Updated {fmtDate(r.updatedAt)}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState href="/admin/jobs/new" cta="New role">
            {q ? `Nothing matches “${q}”.` : current === "all" ? "No roles yet. Add the first one: it starts as a draft with a ready-made application form." : "No roles here."}
          </EmptyState>
        )}
      </section>
      {!showSamples && counts["sample-hidden"] ? (
        <p className="a-hint" style={{ marginTop: 12 }}>
          Sample roles are examples that came with the site. Sample content is off in Settings, so the live site hides them. To make one real, open it and untick “Sample listing” on its Publish tab.
        </p>
      ) : null}
    </>
  );
}
