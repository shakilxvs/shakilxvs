import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminListForms } from "@/modules/recruitment/applications-admin";

export const metadata: Metadata = { title: "Application forms" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/forms");
  const rows = await adminListForms(db);
  return (
    <>
      <PageHead
        title="Application forms"
        lead="Every role has its own form, edited on the role’s Application form tab under Careers. This list shows them all, plus spare forms you can copy from."
      >
        <Link className="btn bp a-btn" href="/admin/forms/new">
          New form
        </Link>
      </PageHead>
      <section className="a-card" aria-label="Forms">
        {rows.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Form</th>
                  <th>Questions</th>
                  <th>Used by</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/forms/${r.id}`}>{r.name}</Link>
                      {r.description ? <span className="a-sub">{r.description}</span> : null}
                    </td>
                    <td>{r.fields}</td>
                    <td>{r.jobs.length ? r.jobs.join(", ") : <span className="a-hint">No roles</span>}</td>
                    <td>
                      <span className="a-pill" data-tone={r.status === "active" ? "ok" : undefined}>
                        {r.status === "active" ? "Active" : "Archived"}
                      </span>
                    </td>
                    <td>{fmtDate(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState href="/admin/forms/new" cta="New form">
            No forms yet. Every role asks the default questions until you attach one.
          </EmptyState>
        )}
      </section>
    </>
  );
}
