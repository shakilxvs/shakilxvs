import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { AUDIT_PAGE_SIZE, auditFilterOptions, auditQuery, listAudit, parseAuditFilters } from "@/modules/audit/queries";

export const metadata: Metadata = { title: "Audit log" };

const fmtTime = (d: Date) => d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Dhaka" });

/** A short, readable view of an entry's details (full JSON is in the CSV). */
function details(diff: unknown): string {
  if (diff === null || diff === undefined) return "";
  const s = typeof diff === "string" ? diff : JSON.stringify(diff);
  return s.length > 160 ? `${s.slice(0, 159)}…` : s;
}

/** Read-only history of what was done in the admin and by whom. Newest first, a page at a time. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db } = await requireAdmin("/admin/audit");
  const sp = await searchParams;
  const filters = parseAuditFilters(sp);
  const pageNo = Number(typeof sp.page === "string" ? sp.page : 1);
  const [list, options] = await Promise.all([listAudit(db, filters, pageNo), auditFilterOptions(db)]);
  const filtered = Object.keys(filters).length > 0;
  const first = list.total ? (list.page - 1) * AUDIT_PAGE_SIZE + 1 : 0;
  const last = (list.page - 1) * AUDIT_PAGE_SIZE + list.rows.length;

  return (
    <>
      <PageHead title="Audit log" lead="Every change made in the admin, sign-in event and export, with who did it and when. Entries can't be edited or removed.">
        <a className="btn bs a-btn" href={`/api/admin/audit.csv${auditQuery(filters)}`} download>
          Export CSV
        </a>
      </PageHead>

      <form className="a-filters" action="/admin/audit" aria-label="Filter the audit log">
        <label className="field" style={{ flex: "1 1 200px" }}>
          Who
          <select className="input" name="actor" defaultValue={filters.actor ?? ""}>
            <option value="">Anyone</option>
            <option value="system">System (no signed-in user)</option>
            {options.actors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.email}
              </option>
            ))}
          </select>
        </label>
        <label className="field" style={{ flex: "1 1 200px" }}>
          Action
          <select className="input" name="action" defaultValue={filters.action ?? ""}>
            <option value="">Any action</option>
            {options.actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="field" style={{ flex: "1 1 160px" }}>
          Record type
          <select className="input" name="entity" defaultValue={filters.entity ?? ""}>
            <option value="">Any</option>
            {options.entities.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        </label>
        <label className="field" style={{ flex: "0 1 170px" }}>
          From
          <input className="input" type="date" name="from" defaultValue={filters.from ?? ""} />
        </label>
        <label className="field" style={{ flex: "0 1 170px" }}>
          To
          <input className="input" type="date" name="to" defaultValue={filters.to ?? ""} />
        </label>
        <div style={{ display: "flex", gap: 8, alignSelf: "flex-end" }}>
          <button type="submit" className="btn bp a-btn">
            Filter
          </button>
          {filtered ? (
            <Link className="btn bs a-btn" href="/admin/audit">
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      <p className="a-hint" aria-live="polite">
        {list.total ? `Showing ${first}–${last} of ${list.total.toLocaleString("en-GB")}. Times are Dhaka time; the CSV uses UTC.` : null}
      </p>

      <section className="a-card" aria-label="Audit entries">
        {list.rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Action</th>
                  <th>Record</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{fmtTime(r.createdAt)}</td>
                    <td>
                      {r.actorEmail ?? (r.actorId ? "Deleted user" : "System")}
                      {r.ip ? <span className="a-sub">{r.ip}</span> : null}
                    </td>
                    <td>
                      <code>{r.action}</code>
                    </td>
                    <td>
                      {r.entity ?? ""}
                      {r.entityId && r.entityId !== "-" ? <span className="a-sub">{r.entityId}</span> : null}
                    </td>
                    <td style={{ maxWidth: 360, overflowWrap: "anywhere" }}>
                      <span className="a-sub" style={{ fontFamily: "var(--mono, monospace)" }}>
                        {details(r.diff)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState>{filtered ? "No entries match these filters." : "Nothing has been logged yet."}</EmptyState>
        )}
      </section>

      {list.pages > 1 ? (
        <nav aria-label="Audit log pages" style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "flex-end", marginTop: 16 }}>
          {list.page > 1 ? (
            <Link className="btn bs a-btn" href={`/admin/audit${auditQuery(filters, { page: String(list.page - 1) })}`} rel="prev">
              Newer
            </Link>
          ) : null}
          <span className="a-hint">
            Page {list.page} of {list.pages}
          </span>
          {list.page < list.pages ? (
            <Link className="btn bs a-btn" href={`/admin/audit${auditQuery(filters, { page: String(list.page + 1) })}`} rel="next">
              Older
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
